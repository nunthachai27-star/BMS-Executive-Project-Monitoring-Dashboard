---
format: bms-progress/1
work_id: HF-ATLAS-RAM
title: Atlas HomeCare – Risk & Alert Map
department: Health Flow
project: Atlas HomeCare
workstream: Product Development
owner: Nuntachai
co_owners: [HealthFlow Dev]
report_date: 2026-11-26
start_date: 2026-11-01
due_date: 2026-12-20
status: WAITING_DECISION
risk: HIGH
impact: กระทบ Go-live 20 ธ.ค. — SLA และ Escalation ยังทำไม่ได้
---

# Atlas HomeCare – Risk & Alert Map

ติดตามผู้ป่วย HomeCare ที่มีความผิดปกติบนแผนที่แบบ Real-time
(รายละเอียดฟังก์ชันอยู่ใน TLS HF-ATLAS-TLS-001)

## Phases

| Phase | Weight | Progress | Start | End |
|---|---:|---:|---|---|
| Requirement | 10 | 100 | 2026-11-01 | 2026-11-05 |
| Design | 10 | 100 | 2026-11-04 | 2026-11-10 |
| Development | 40 | 70 | 2026-11-08 | 2026-12-04 |
| Integration | 15 | 50 | 2026-11-20 | 2026-12-08 |
| Testing | 15 | 30 | 2026-11-25 | 2026-12-11 |
| UAT | 5 | 0 | 2026-12-12 | 2026-12-17 |
| Production | 5 | 0 | 2026-12-18 | 2026-12-20 |

## Tasks

### Requirement
- [x] Requirement จากโรงพยาบาลนำร่อง
- [x] Scope In/Out

### Design
- [x] TLS HF-ATLAS-TLS-001
- [x] UI Design SCR-001

### Development

#### F01 Risk Map — ON_TRACK
- [x] Map Component
- [x] Patient Marker
- [x] Risk Marker Color
- [x] Patient Popup
- [ ] Marker Clustering
- [ ] Heatmap
- [ ] Real-time Update

#### F02 Alert Engine — AT_RISK
- [x] Alert Rule Model
- [x] BP Rule
- [x] SpO2 Rule
- [ ] Glucose Rule
- [ ] Fall Detection Rule
- [ ] Overdue Visit Rule
- [ ] Escalation Rule

#### F03 Alert Queue — AT_RISK
- [x] Alert List
- [x] Search
- [x] Priority Filter
- [ ] Assignment
- [ ] SLA Timer
- [ ] Bulk Action

#### API
- [x] GET /patients/risk
- [x] GET /alerts
- [x] GET /alerts/{id}
- [x] POST /alerts/{id}/ack
- [ ] POST /alerts/{id}/assign
- [ ] POST /alerts/{id}/resolve
- [ ] GET /map/heatmap

### Integration

#### HOSxP
- [x] Patient
- [x] Visit
- [x] Vital Sign
- [ ] Discharge
- [ ] Home Visit Result

#### MyAtlas
- [x] Patient Mapping
- [ ] CGM
- [ ] Smart Watch
- [ ] Push Notification

### Testing
- [x] Test case 80 เคส
- [ ] แก้ TC-014 Alert duplicated
- [ ] แก้ TC-027 Heatmap incorrect location
- [ ] แก้ TC-035 Assignment status not updated
- [ ] Integration Test
- [ ] Security Test

### UAT
- [ ] เตรียม UAT
- [ ] UAT ผ่าน
- [ ] User Manual

### Production
- [ ] Release Note
- [ ] ขึ้นระบบจริง

## Summary

### Problem
ยังไม่สรุป SLA การเยี่ยมบ้านและ Escalation Rule ทำให้ทำ SLA Timer, Overdue Visit Rule และ Escalation ไม่ได้
CGM API ของ MyAtlas timeout และผู้ป่วยบางรายไม่มีพิกัด

### Solution
เสนอใช้ SLA 3 วันทุกเคส (Option A) ไปก่อน และออกแบบฐานข้อมูลให้รองรับ SLA ตามกลุ่มโรคภายหลัง
พิจารณาเลื่อน CGM / Smart Watch ไป Phase 2

### Result
Risk Marker และ Alert Queue เสร็จ ทดสอบแล้ว 50 จาก 80 เคส ผ่าน 42 ไม่ผ่าน 8

### Next Action
- [ ] สรุป SLA (DEC-001) — Product Owner — 2026-11-30
- [ ] ปิด Heatmap — Frontend Team — 2026-12-04
- [ ] ปิด Assignment API — Backend Team — 2026-12-04
- [ ] Integration Test — HealthFlow Dev — 2026-12-11
- [ ] เตรียม UAT — HealthFlow Dev — 2026-12-14

## Issues

| ID | Issue | Impact | Owner | Status | Due |
|---|---|---|---|---|---|
| ISS-001 | ยังไม่สรุป SLA | HIGH | Product | BLOCKED | 2026-11-30 |
| ISS-002 | CGM API Timeout | MEDIUM | Backend | OPEN | |
| ISS-003 | Location Missing | MEDIUM | Integration | OPEN | |

## Decisions

| ID | Topic | Options | Owner | Due | Status |
|---|---|---|---|---|---|
| DEC-001 | Home Visit SLA | A: ทุก Case ภายใน 3 วัน / B: กำหนด SLA ตามกลุ่มโรค | Product Owner | 2026-11-30 | PENDING |

## Testing

| Total | Passed | Failed | Pending |
|---:|---:|---:|---:|
| 80 | 42 | 8 | 30 |

- TC-014 Alert duplicated
- TC-027 Heatmap incorrect location
- TC-035 Assignment status not updated

## This Week
- [x] Risk Marker
- [x] Alert Queue
- [ ] Heatmap
- [ ] Glucose Alert
- [ ] Assignment

## Next Week
- [ ] SLA Monitoring
- [ ] Case Manager Escalation
- [ ] Integration Test
- [ ] UAT Preparation

## Release Readiness
- [x] Requirement
- [x] TLS
- [x] UI Design
- [ ] Development
- [ ] API
- [ ] Integration
- [ ] Unit Test
- [ ] Security Test
- [ ] UAT
- [ ] User Manual
- [ ] Release Note
- [ ] Production

## Change Log

| Date | Version | Change |
|---|---|---|
| 2026-11-20 | 0.1 | Initial TLS |
| 2026-11-23 | 0.5 | Add Alert Rule |
| 2026-11-26 | 1.0 | Add Progress Tracking |
