import { connection, NextResponse } from "next/server"
import { sheetUrl } from "@/lib/google-sheets"

/** Redirect to the Google Sheet. Read at request time, so it works in a Docker image built without env vars. */
export async function GET() {
  await connection()
  return NextResponse.redirect(sheetUrl())
}
