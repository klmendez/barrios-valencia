import { google, type drive_v3 } from "googleapis";

type DriveScope = "contact" | "cases";
const clients = new Map<DriveScope, drive_v3.Drive>();
const credentials = new Map<DriveScope, InstanceType<typeof google.auth.OAuth2>>();

function driveAuth(scope: DriveScope) {
  const cached = credentials.get(scope);
  if (cached) return cached;
  const internal = [process.env.GOOGLE_CASES_CLIENT_ID, process.env.GOOGLE_CASES_CLIENT_SECRET, process.env.GOOGLE_CASES_REFRESH_TOKEN];
  const [clientId, secret, refresh] = scope === "cases" && internal.some(Boolean)
    ? internal
    : [process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REFRESH_TOKEN];
  if (!clientId || !secret || !refresh) return null;
  const auth = new google.auth.OAuth2(clientId, secret);
  auth.setCredentials({ refresh_token: refresh });
  credentials.set(scope, auth);
  return auth;
}

export function getDriveClient(scope: DriveScope = "contact") {
  const cached = clients.get(scope);
  if (cached) return cached;
  const auth = driveAuth(scope);
  if (!auth) return null;
  const drive = google.drive({ version: "v3", auth });
  clients.set(scope, drive);
  return drive;
}

export async function driveAccessToken() {
  const auth = driveAuth("cases");
  return auth ? (await auth.getAccessToken()).token : null;
}
