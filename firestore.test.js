const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validConfigPayload(uid, createdAt, updatedAt) {
  return {
    userId: uid,
    companyName: "Apex Manufacturing Ltd.",
    employeeName: "Alex Rivera",
    employeeId: "EMP-1042",
    designation: "Production Specialist",
    currencySymbol: "$",
    basicSalary: 3200.0,
    houseRent: 800.0,
    medicalAllowance: 250.0,
    otherAllowance: 100.0,
    attendanceBonus: 150.0,
    otRate: 30.77,
    otDivisor: 104.0,
    transportRate: 12.0,
    foodRate: 15.0,
    allowanceMode: "DAILY|DAILY",
    cycleStartDay: 26,
    weeklyOffDay: "FRIDAY",
    absentRule: "BASIC_CYCLE_DAYS",
    taxPercent: 5.0,
    fixedDeduction: 25.0,
    createdAt: createdAt,
    updatedAt: updatedAt,
  };
}

function validPayslipPayload(uid, createdAt, updatedAt) {
  return {
    userId: uid,
    slipNumber: "SLIP/67980",
    monthOrder: 202609,
    monthLabel: "September 2026",
    periodStart: "2026-08-26",
    periodEnd: "2026-09-25",
    cycleCalendarDays: 31,
    workingDays: 24.0,
    basicAbsentDays: 1.0,
    fridayDays: 5.0,
    holidayDays: 1.0,
    cOffDays: 0.0,
    otHours: 47.5,
    grossEarnings: 17534.42,
    absentDeduction: 224.19,
    netPayable: 17310.23,
    createdAt: createdAt,
    updatedAt: updatedAt,
  };
}

function validAttendanceDayPayload(uid, createdAt, updatedAt) {
  return {
    userId: uid,
    dateKey: "2026-09-14",
    status: "BASIC_ABSENT",
    otHours: 0.0,
    note: "Absent day",
    createdAt: createdAt,
    updatedAt: updatedAt,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user: cannot read or write config, payslips, or attendance_days", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const now = new Date(Date.now() - 1000);
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("config").get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("config").doc("default").set(
      validConfigPayload(ALICE_UID, now, now)
    )
  );
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("payslips").get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("attendance_days").get());
});

test("Authenticated owner: valid PayrollConfig create, get, partial update, and delete succeed", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 10000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("config").doc("default").set(
      validConfigPayload(ALICE_UID, created, created)
    )
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("config").doc("default").get()
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("config").doc("default").update({
      companyName: "Nova Logistics Inc.",
      basicSalary: 4500.0,
      absentRule: "GROSS_30_DAYS",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject invalid absentRule enum
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("config").doc("default").update({
      absentRule: "INVALID_RULE",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject ghost field on create
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("config").doc("other").set({
      ...validConfigPayload(ALICE_UID, created, created),
      isAdmin: true,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("config").doc("default").delete()
  );
});

test("Authenticated owner: valid payslip create, list, partial update, and delete succeed", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 10000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("payslips").doc("slip_202609").set(
      validPayslipPayload(ALICE_UID, created, created)
    )
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("payslips").get()
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("payslips").doc("slip_202609").update({
      otHours: 50.0,
      netPayable: 17477.31,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("payslips").doc("slip_202609").update({
      createdAt: new Date(Date.now() - 500),
      updatedAt: new Date(Date.now() - 500),
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("payslips").doc("slip_202609").delete()
  );
});

test("Authenticated owner: valid attendance_days create, list, partial update succeed", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 10000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("attendance_days").doc("day_2026_09_14").set(
      validAttendanceDayPayload(ALICE_UID, created, created)
    )
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("attendance_days").get()
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("attendance_days").doc("day_2026_09_14").update({
      status: "COFF",
      otHours: 2.0,
      note: "Converted to C-Off day",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
});

test("Cross-user isolation: Alice cannot read or modify Bob's config, payslips, or attendance", async () => {
  const created = new Date(Date.now() - 10000);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection("users").doc(BOB_UID).collection("config").doc("default").set(
      validConfigPayload(BOB_UID, created, created)
    );
    await context.firestore().collection("users").doc(BOB_UID).collection("payslips").doc("slip_202609").set(
      validPayslipPayload(BOB_UID, created, created)
    );
  });

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  await assertFails(aliceDb.collection("users").doc(BOB_UID).collection("config").doc("default").get());
  await assertFails(
    aliceDb.collection("users").doc(BOB_UID).collection("config").doc("default").update({
      companyName: "Hacked Corp",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertFails(aliceDb.collection("users").doc(BOB_UID).collection("payslips").get());
  await assertFails(aliceDb.collection("users").doc(BOB_UID).collection("transactions").get());
});

test("Authenticated owner: valid transaction create, list, partial update, and delete succeed", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 10000);
  const txRef = aliceDb.collection("users").doc(ALICE_UID).collection("transactions").doc("tx_1");

  await assertSucceeds(
    txRef.set({
      userId: ALICE_UID,
      merchant: "Shwapno Supermarket",
      amount: 1450.0,
      category: "Groceries",
      dateKey: "2026-11-27",
      suggestedByAi: true,
      note: "Weekly vegetables and rice",
      createdAt: created,
      updatedAt: created,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("transactions").get()
  );

  await assertSucceeds(
    txRef.update({
      category: "Utilities",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertFails(
    txRef.update({
      amount: -50.0,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(txRef.delete());
});
