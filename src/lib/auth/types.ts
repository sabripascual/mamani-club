export type MemberRole = "admin" | "moderator" | "member";

/** Admin o moderadora: ven el panel (las moderadoras, solo notificaciones y categorías). */
export const canModerate = (role: MemberRole) => role === "admin" || role === "moderator";
export const ROLE_LABEL: Record<MemberRole, string> = { admin: "Admin", moderator: "Moderadora", member: "Integrante" };
export type MemberStatus = "pending" | "active" | "inactive" | "rejected";

export type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  username: string;
  nickname: string | null;
  avatar_path: string | null;
  role: MemberRole;
  status: MemberStatus;
  joined_at: string | null;
  created_at: string;
  must_change_password: boolean;
  birth_date: string | null;
};

export const PROFILE_COLUMNS =
  "id, first_name, last_name, username, nickname, avatar_path, role, status, joined_at, created_at, must_change_password, birth_date";
