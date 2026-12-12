export type Role = "STUDENT" | "ADMIN";
export type PlaceType = "MESS" | "CANTEEN" | "LIBRARY" | "STUDY_ROOM" | "OTHER";
export type Level = "NO_DATA" | "EMPTY" | "LOW" | "MODERATE" | "BUSY" | "FULL" | "ACTIVE";

export interface User {
  id: number;
  name: string;
  email: string;
  rollNumber: string | null;
  role: Role;
  department: string | null;
  yearOfStudy: number | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface PlaceStatus {
  id: number;
  name: string;
  type: PlaceType;
  location: string | null;
  capacity: number | null;
  /** False when the camera hasn't reported in the last 2 minutes; people is then null. */
  live: boolean;
  people: number | null;
  level: Level;
  percent: number | null;
  countAt: string | null;
}

export interface AdminPlace {
  id: number;
  name: string;
  type: PlaceType;
  location: string | null;
  capacity: number | null;
  active: boolean;
  hasCamera: boolean;
  live: boolean;
  people: number | null;
  countAt: string | null;
}

/** The camera key appears only in this response, right after it's made. */
export interface CameraKeyResponse {
  place: AdminPlace;
  cameraKey: string;
}

export interface LostItem {
  id: number;
  kind: "LOST" | "FOUND";
  status: "OPEN" | "RESOLVED";
  title: string;
  description: string | null;
  location: string | null;
  contactNote: string | null;
  photoUrl: string | null;
  postedBy: string;
  createdAt: string;
}

export interface CampusEvent {
  id: number;
  title: string;
  description: string | null;
  location: string | null;
  startsAt: string;
}

export interface OutboxEntry {
  id: number;
  to: string;
  subject: string;
  body: string;
  sentAt: string;
}

export interface ShuttleStatus {
  id: number;
  name: string;
  route: string | null;
  live: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  positionAt: string | null;
}

export interface AdminShuttle {
  id: number;
  name: string;
  route: string | null;
  driveToken: string;
  live: boolean;
  positionAt: string | null;
}
