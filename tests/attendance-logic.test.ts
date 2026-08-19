import { describe, it, expect } from "vitest";
import { deriveAttendanceStatus, type DayContext } from "@/server/services/attendance.service";

const WORKING_DAY: DayContext = {
  isWeeklyOff: false,
  isHoliday: false,
  isOnLeave: false,
  leaveFraction: 0,
  isPaidLeave: false,
};

const HALF_DAY_THRESHOLD = 240; // 4 hours

describe("attendance status derivation", () => {
  it("marks a full worked day present", () => {
    const result = deriveAttendanceStatus({
      checkInAt: new Date("2026-08-10T09:30:00Z"),
      workedMinutes: 480,
      dayContext: WORKING_DAY,
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("PRESENT");
  });

  it("marks a short day as half day", () => {
    const result = deriveAttendanceStatus({
      checkInAt: new Date("2026-08-10T09:30:00Z"),
      workedMinutes: 180,
      dayContext: WORKING_DAY,
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("HALF_DAY");
  });

  it("treats exactly the threshold as a full day, not a half day", () => {
    const result = deriveAttendanceStatus({
      checkInAt: new Date("2026-08-10T09:30:00Z"),
      workedMinutes: HALF_DAY_THRESHOLD,
      dayContext: WORKING_DAY,
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("PRESENT");
  });

  it("marks a working day with no check-in as absent", () => {
    const result = deriveAttendanceStatus({
      checkInAt: null,
      workedMinutes: null,
      dayContext: WORKING_DAY,
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("ABSENT");
  });

  it("marks a holiday when nobody worked", () => {
    const result = deriveAttendanceStatus({
      checkInAt: null,
      workedMinutes: null,
      dayContext: { ...WORKING_DAY, isHoliday: true, holidayName: "Diwali" },
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("HOLIDAY");
  });

  it("marks a weekly off when nobody worked", () => {
    const result = deriveAttendanceStatus({
      checkInAt: null,
      workedMinutes: null,
      dayContext: { ...WORKING_DAY, isWeeklyOff: true },
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("WEEKLY_OFF");
  });

  it("marks approved full-day leave as on leave", () => {
    const result = deriveAttendanceStatus({
      checkInAt: null,
      workedMinutes: null,
      dayContext: { ...WORKING_DAY, isOnLeave: true, leaveFraction: 1, isPaidLeave: true },
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("ON_LEAVE");
  });

  it("marks approved half-day leave as a half day", () => {
    const result = deriveAttendanceStatus({
      checkInAt: null,
      workedMinutes: null,
      dayContext: { ...WORKING_DAY, isOnLeave: true, leaveFraction: 0.5, isPaidLeave: true },
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("HALF_DAY");
  });

  it("counts someone who actually worked on a holiday as present, not holiday", () => {
    // Working a holiday must not be erased — it drives overtime and pay.
    const result = deriveAttendanceStatus({
      checkInAt: new Date("2026-11-08T10:00:00Z"),
      workedMinutes: 300,
      dayContext: { ...WORKING_DAY, isHoliday: true, holidayName: "Diwali" },
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("PRESENT");
  });

  it("counts someone who worked a weekly off as present", () => {
    const result = deriveAttendanceStatus({
      checkInAt: new Date("2026-08-09T10:00:00Z"),
      workedMinutes: 420,
      dayContext: { ...WORKING_DAY, isWeeklyOff: true },
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("PRESENT");
  });

  it("handles a check-in with no check-out yet as present", () => {
    const result = deriveAttendanceStatus({
      checkInAt: new Date("2026-08-10T09:30:00Z"),
      workedMinutes: null,
      dayContext: WORKING_DAY,
      halfDayThresholdMinutes: HALF_DAY_THRESHOLD,
    });
    expect(result.status).toBe("PRESENT");
  });
});
