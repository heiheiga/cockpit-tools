use super::*;
use crate::models::codex::CodexQuota;
use codex_local_access::wakeup_quota_exhausted;
use serde_json::json;

fn quota() -> CodexQuota {
    let now = now_ts();
    serde_json::from_value(json!({
        "hourly_percentage": 0, "hourly_window_present": true, "hourly_reset_time": now + 600,
        "weekly_percentage": 50, "weekly_window_present": true, "weekly_reset_time": now + 900,
        "raw_data": {"rate_limit": {
            "primary_window": {"used_percent": 100},
            "secondary_window": {"used_percent": 50}
        }}
    }))
    .unwrap()
}

#[test]
fn either_window_can_skip_but_only_before_its_own_reset() {
    let mut a = quota();
    assert!(wakeup_quota_exhausted(&a));
    a.hourly_reset_time = Some(now_ts());
    assert!(!wakeup_quota_exhausted(&a));
    let q = &mut a;
    q.weekly_percentage = 0;
    q.raw_data.as_mut().unwrap()["rate_limit"]["secondary_window"]["used_percent"] = json!(100);
    assert!(wakeup_quota_exhausted(&a));
    a.weekly_reset_time = None;
    assert!(!wakeup_quota_exhausted(&a));
}

#[test]
fn uncertain_zero_does_not_suppress_wakeups() {
    for present in [None, Some(false)] {
        let mut a = quota();
        a.hourly_window_present = present;
        assert!(!wakeup_quota_exhausted(&a));
    }
    let mut a = quota();
    a.raw_data.as_mut().unwrap()["rate_limit"]["primary_window"]["used_percent"] = json!(99.9);
    assert!(!wakeup_quota_exhausted(&a));
    a.raw_data = None;
    assert!(!wakeup_quota_exhausted(&a));
}

#[test]
fn usable_credits_preserve_scheduled_wakeups() {
    for credits in [
        json!({"balance": "0.1"}),
        json!({"unlimited": true}),
        json!({"has_credits": true}),
    ] {
        let mut a = quota();
        a.raw_data.as_mut().unwrap()["credits"] = credits;
        assert!(!wakeup_quota_exhausted(&a));
    }
    let mut a = quota();
    a.raw_data.as_mut().unwrap()["spend_control"] = json!({"individual_limit": {"remaining": 1}});
    assert!(!wakeup_quota_exhausted(&a));
}

#[test]
fn legacy_quota_switch_is_ignored_and_removed_when_saving() {
    for enabled in [false, true] {
        let schedule: CodexWakeupSchedule =
            serde_json::from_value(json!({"kind":"daily", "skipExhaustedAccounts":enabled}))
                .unwrap();
        let saved = serde_json::to_value(normalize_schedule(&schedule)).unwrap();
        assert!(saved.get("skipExhaustedAccounts").is_none());
    }
}

#[test]
fn quota_skips_are_neither_successes_nor_failures() {
    let mut record: CodexWakeupHistoryItem = serde_json::from_value(json!({
        "id":"r", "runId":"run", "timestamp":1, "triggerType":"scheduled",
        "accountId":"a", "accountEmail":"a@example.invalid", "success":false
    }))
    .unwrap();
    let failure = record.clone();
    record.status = Some(SKIPPED_QUOTA.into());
    let mut records = vec![record];
    assert_eq!(batch_outcome(&records), (SKIPPED_QUOTA, 0, 0));
    let mut success = failure.clone();
    success.success = true;
    records.push(success);
    assert_eq!(batch_outcome(&records), ("success", 1, 0));
    records.push(failure);
    assert_eq!(batch_outcome(&records), ("error", 1, 1));
}

#[test]
fn manual_weekly_reset_claims_codex_batch_once_after_delay() {
    use crate::models::codex::{CodexAccount, CodexTokens};
    use crate::modules::codex_wakeup_scheduler::quota_reset_timing_for_accounts;

    for (window, delay, next) in [("either", 0, Some(9000)), ("secondary_window", 2, None)] {
        let dir = tempfile::tempdir().unwrap();
        let store = run_store::RunStore::new(dir.path().join("codex_wakeup_tasks.json"));
        let task: CodexWakeupTask = serde_json::from_value(json!({
            "id": "weekly", "name": "weekly", "enabled": true,
            "createdAt": 1, "updatedAt": 1, "accountIds": ["account"],
            "schedule": {
                "kind": "quota_reset",
                "quotaResetWindow": window,
                "quotaResetDelayMinutes": delay
            }
        })).unwrap();
        let mut state = CodexWakeupState { enabled: true, tasks: vec![task], ..Default::default() };
        store.save_rules(&state, &[]).unwrap();
        let mut account = CodexAccount::new("account".into(), "account@example.invalid".into(), CodexTokens {
            id_token: String::new(), access_token: String::new(), refresh_token: None,
        });
        let mut snapshot = quota();
        snapshot.hourly_percentage = 100;
        snapshot.hourly_reset_time = Some(9900);
        for (at, remaining, reset) in [(100, 100, 500), (110, 10, 500), (120, 10, 550)] {
            snapshot.weekly_percentage = remaining;
            snapshot.weekly_reset_time = Some(reset);
            account.quota = Some(snapshot.clone());
            account.usage_updated_at = Some(at);
            let task = &mut state.tasks[0];
            let timing = quota_reset_timing_for_accounts(task, std::slice::from_ref(&account), at);
            assert_eq!(timing.due, None);
            task.weekly_quota_observations = timing.weekly_observations;
            task.quota_reset_plan = timing.plan;
        }
        snapshot.weekly_percentage = 100;
        snapshot.weekly_reset_time = next;
        account.quota = Some(snapshot);
        account.usage_updated_at = Some(130);
        let task = &mut state.tasks[0];
        let due_at = 130 + i64::from(delay) * 60;
        let timing = quota_reset_timing_for_accounts(task, std::slice::from_ref(&account), 130);
        if delay == 0 {
            assert_eq!(timing.due, Some(due_at));
        } else {
            assert_eq!(timing.due, None);
            assert_eq!(timing.next, Some(due_at));
        }
        task.weekly_quota_observations = timing.weekly_observations;
        task.quota_reset_plan = timing.plan;
        store.save_run(task).unwrap();

        let mut reopened = store.load().unwrap();
        let timing = quota_reset_timing_for_accounts(&reopened.tasks[0], std::slice::from_ref(&account), due_at);
        assert_eq!(timing.due, Some(due_at));
        let claimed = task_state::claim_in_state(&mut reopened, "weekly", timing.due, true, due_at).unwrap();
        store.save_run(&claimed).unwrap();
        // Poll both the cached snapshot and a newer snapshot that still reports 100%.
        for fresh in [false, true] {
            if fresh {
                account.usage_updated_at = Some(due_at + 2);
            }
            let task = &store.load().unwrap().tasks[0];
            let timing = quota_reset_timing_for_accounts(task, std::slice::from_ref(&account), due_at + 2);
            assert_eq!(timing.due, None);
        }
    }
}
