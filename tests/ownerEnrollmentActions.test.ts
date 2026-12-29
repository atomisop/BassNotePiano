import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EnrollmentInput } from "@/lib/ownerEnrollment";
import { enrollmentContextAction, enrollmentSlotAction, enrollStudentAction } from "@/app/(dashboard)/admin/payment-plans/enrollment-actions";

const mocks = vi.hoisted(() => ({
  session: vi.fn(), context: vi.fn(), slot: vi.fn(), enroll: vi.fn(), once: vi.fn(), notice: vi.fn(), refresh: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ getServerAuthSession: mocks.session }));
vi.mock("@/lib/adminNotifications", () => ({ isOwnerEmail: (email: string) => email === "owner@example.com" }));
vi.mock("@/lib/ownerEnrollment", () => ({ getEnrollmentContext: mocks.context, getEnrollmentSlot: mocks.slot, enrollStudent: mocks.enroll }));
vi.mock("@/lib/idempotency", async (original) => ({ ...await original<typeof import("@/lib/idempotency")>(), runOnce: mocks.once }));
vi.mock("@/lib/notifyScope", () => ({ withStudentNotice: mocks.notice }));
vi.mock("@/lib/paymentPlans", () => ({ PaymentPlanError: class extends Error {} }));
vi.mock("@/lib/actionErrors", () => ({ knownOrReported: () => "Unable to enroll." }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.refresh }));

const owner = { user: { id: "owner-id", email: "owner@example.com", role: "ADMIN" } };
const key = "enrollment-attempt-1";
const input: EnrollmentInput = {
  email: "student@example.com", name: "Sam Example", accountId: null, waitingPlanId: null, term: "MONTHLY",
  scheduleId: "time", chunkIndex: 0, newTime: null, firstClassDate: "2027-01-05", firstBill: "waived", paymentMethod: "ZELLE", expectedPriceCents: 10000,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.once.mockImplementation((_user, _scope, _key, work) => work());
  mocks.notice.mockImplementation((_notify, work) => work());
});

describe("owner enrollment actions", () => {
  it.each([
    null,
    { user: { role: "STUDENT", email: owner.user.email } },
    { user: { role: "ADMIN", email: "staff@example.com" } },
  ])("blocks account lookup, scheduling and activation for %j", async (session) => {
    mocks.session.mockResolvedValue(session);
    expect(await enrollmentContextAction(input.email)).toMatchObject({ ok: false });
    expect(await enrollmentSlotAction(input.email, { dayOfWeek: 2, startTime: "14:00" })).toMatchObject({ ok: false });
    expect(await enrollStudentAction(input, key, true)).toMatchObject({ ok: false });
    for (const service of [mocks.context, mocks.slot, mocks.enroll, mocks.once, mocks.refresh]) expect(service).not.toHaveBeenCalled();
  });

  it("requires a valid request key and takes the actor from the session", async () => {
    mocks.session.mockResolvedValue(owner);
    mocks.enroll.mockResolvedValue({ planId: "new-plan" });
    expect(await enrollStudentAction(input, "", true)).toMatchObject({ ok: false });
    expect(mocks.once).not.toHaveBeenCalled();
    expect(await enrollStudentAction(input, key, false)).toMatchObject({ ok: true, result: { planId: "new-plan" } });
    expect(mocks.once).toHaveBeenCalledWith(owner.user.id, "plan.enroll", key, expect.any(Function), expect.any(Object));
    expect(mocks.notice).toHaveBeenCalledWith(false, expect.any(Function));
    expect(mocks.enroll).toHaveBeenCalledWith(owner.user.id, input);
    expect(mocks.refresh).toHaveBeenCalledWith("/", "layout");
  });
});
