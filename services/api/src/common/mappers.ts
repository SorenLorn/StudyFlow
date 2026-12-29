import type { User } from '@studyflow/contracts';

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  createdAt: Date;
}

/** Maps a user record to the public `User` contract shape (never exposes passwordHash). */
export function toPublicUser(user: UserRecord): User {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt.toISOString(),
  };
}
