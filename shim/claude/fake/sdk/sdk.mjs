// what fake/npm installs as the agent sdk: the two reads the bridge makes
// without claude code, over one made-up session.
const session = '00000000-0000-4000-8000-000000000001';

export async function listSessions({ dir }) {
  return [{ sessionId: session, summary: 'a stored session', firstPrompt: 'hello from the store', cwd: dir, createdAt: 1, lastModified: 2 }];
}

export async function getSessionMessages(id) {
  if (id !== session) return [];
  const message = (type, uuid, content) => ({ type, uuid, session_id: id, message: { role: type, content }, parent_tool_use_id: null });
  return [
    message('user', '00000000-0000-4000-8000-000000000002', 'hello from the store'),
    message('assistant', '00000000-0000-4000-8000-000000000003', [{ type: 'text', text: 'hello back' }]),
  ];
}
