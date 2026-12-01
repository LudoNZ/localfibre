import { NextRequest, NextResponse } from "next/server"
import { db, FieldValue } from "@/lib/firebaseAdmin"
import { verifyAdmin } from "@/lib/adminAuth"
import { parseEmailTemplate } from "@/lib/emailTemplates"

const templatesDoc = () => db.collection("settings").doc("emailTemplates")

/** The admins' wording for the "your machine is ready" email */
export async function GET(request: NextRequest) {
  const { denied } = await verifyAdmin(request)
  if (denied) return denied

  try {
    const snap = await templatesDoc().get()
    return NextResponse.json({ machineReady: parseEmailTemplate(snap.data()?.machineReady) })
  } catch (error) {
    console.error("Error loading email templates:", error)
    return NextResponse.json({ error: "Failed to load the email wording" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const { uid, denied } = await verifyAdmin(request)
  if (denied) return denied

  try {
    const body = await request.json()
    const machineReady = parseEmailTemplate(body.machineReady)
    await templatesDoc().set(
      { machineReady, updatedBy: uid, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    )
    return NextResponse.json({ machineReady })
  } catch (error) {
    console.error("Error saving email templates:", error)
    return NextResponse.json({ error: "Failed to save the email wording" }, { status: 500 })
  }
}
