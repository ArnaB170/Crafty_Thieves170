import { NextResponse } from "next/server";
import { getCurrentSession, noStoreHeaders } from "@/lib/auth-store";
import { listUserRoleRequests, submitRoleRequest, type RoleApplicationInput } from "@/lib/role-requests";
import { assertSameOrigin, checkSharedRateLimit, tooManyRequests } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Your own applications. */
export async function GET() {
  const session = await getCurrentSession();
  if (!session || session.suspended) {
    return NextResponse.json({ error: "Sign in to see your applications." }, { status: 401, headers: noStoreHeaders() });
  }
  const requests = await listUserRoleRequests(session.authUserId);
  return NextResponse.json({ requests }, { status: 200, headers: noStoreHeaders() });
}

/** Apply to be a verifier or official. Accepts JSON, or a form with an optional document. */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to apply." }, { status: 401, headers: noStoreHeaders() });
  }
  if (session.suspended) {
    return NextResponse.json({ error: "Suspended accounts can't apply for roles." }, { status: 403, headers: noStoreHeaders() });
  }
  if (!session.emailConfirmed) {
    return NextResponse.json({ error: "Confirm your email address before applying." }, { status: 403, headers: noStoreHeaders() });
  }

  const limit = await checkSharedRateLimit(`role-apply:${session.authUserId}`, 5, 24 * 60 * 60_000);
  if (!limit.allowed) {
    const t = tooManyRequests(limit, "Too many applications today. Try again tomorrow.");
    return NextResponse.json(t.body, t.init);
  }

  const input: RoleApplicationInput = { requestedRole: "", justification: "" };
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      input.requestedRole = str(form.get("requestedRole")) ?? "";
      input.requestedDepartment = str(form.get("requestedDepartment"));
      input.designation = str(form.get("designation"));
      input.organization = str(form.get("organization"));
      input.registrationNo = str(form.get("registrationNo"));
      input.justification = str(form.get("justification")) ?? "";
      input.supportingInfo = str(form.get("supportingInfo"));
      const file = form.get("document");
      if (file instanceof File && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) {
          return NextResponse.json(
            { error: "The document must be under 5 MB.", fields: { document: "The document must be under 5 MB." } },
            { status: 422, headers: noStoreHeaders() }
          );
        }
        input.document = new Uint8Array(await file.arrayBuffer());
      }
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      input.requestedRole = str(body.requestedRole) ?? "";
      input.requestedDepartment = str(body.requestedDepartment);
      input.designation = str(body.designation);
      input.organization = str(body.organization);
      input.registrationNo = str(body.registrationNo);
      input.justification = str(body.justification) ?? "";
      input.supportingInfo = str(body.supportingInfo);
    }
  } catch {
    return NextResponse.json({ error: "The form could not be read." }, { status: 400, headers: noStoreHeaders() });
  }

  const result = await submitRoleRequest(session.user, session.authUserId, input);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, ...("fields" in result && result.fields ? { fields: result.fields } : {}) },
      { status: result.status, headers: noStoreHeaders() }
    );
  }
  return NextResponse.json({ request: result.request }, { status: 201, headers: noStoreHeaders() });
}
