export type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  status: string;
  last_seen: string;
  created_at: string;
};

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
  created_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  kind: string;
  body: string;
  reply_to: string | null;
  forwarded: boolean;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  _status?: "sending" | "failed";
};

export type Reaction = {
  message_id: string;
  conversation_id: string;
  user_id: string;
  emoji: string;
};

export type Pin = {
  message_id: string;
  conversation_id: string;
  pinned_by: string;
  pinned_at: string;
};

export type Member = {
  conversation_id: string;
  user_id: string;
  role: string;
  last_read_at: string;
  last_delivered_at: string;
};

export type Conversation = {
  id: string;
  type: "direct" | "group";
  title: string | null;
  avatar_url: string | null;
  last_message_at: string;
};

export type Overview = {
  conv_id: string;
  conv_type: "direct" | "group";
  conv_title: string | null;
  conv_avatar: string | null;
  conv_last_at: string;
  last_id: string | null;
  last_body: string | null;
  last_kind: string | null;
  last_sender: string | null;
  last_deleted: boolean | null;
  last_created: string | null;
  unread_count: number;
  other_user_id: string | null;
};
