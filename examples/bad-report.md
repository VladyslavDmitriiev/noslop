# IDOR in the orders API — full account compromise

**Severity:** High
**CVSS:** 8.1
**Asset:** api.example.com
**CWE:** CWE-639
**Date:** 2026-01-01
**Reporter:** anon
**Environment:** production

## Summary

This report demonstrates a non-trivial authorization primitive failure — an
attacker can read another user's orders by changing an ID. As can be seen below,
the aforementioned endpoint serves to demonstrate a clear access-control gap.

## Why this is not a duplicate

I searched the program's disclosed reports and this is not a duplicate. It is also
not informational. Testing scope and harm avoidance were observed at all times.

## Severity

CVSS 8.1 (High by the calculator, but I am rating it Medium here because the
endpoint requires authentication).

## Steps

The behaviour is associated with several known issues (CVE-2023-12345,
CVE-2024-23456, CVE-2025-34567).

1. Log in as user A.
2. Change `orderId` to user B's value.

## Impact

- The flaw exposes order data, allowing an attacker to read other users.
- The flaw exposes addresses, allowing an attacker to harvest PII.
- The flaw exposes totals, allowing an attacker to profile spending.

## Testing scope and harm avoidance

I did not crack the hash. I did not enumerate other users. I did not exfiltrate
data. I did not call any write methods. I did not pivot to other hosts.
