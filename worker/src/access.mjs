export function canReadDocument(doc,user,granted=false) {
 if (!doc) return false;
 if (user?.active === 1 && user.role === 'admin') return true;
 if (doc.status !== 'published') return false;
 if (doc.visibility === 'public') return true;
 if (user?.active !== 1) return false;
 return doc.visibility === 'members' || (doc.visibility === 'private' && granted === true);
}
export function sameOrigin(request) {
 return request.headers.get('Origin') === new URL(request.url).origin;
}
export async function sessionUser(request,db) {
 const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-poullic=([a-f0-9]{64})(?:;|$)/)?.[1];
 if (!token) return null;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 return await db.prepare('SELECT users.id, users.role, users.active FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires_at>? AND users.active=1 AND (users.role=\'admin\' OR (users.id<>\'poullic-shared-visitor\' AND EXISTS (SELECT 1 FROM member_credentials c WHERE c.user_id=users.id)))').bind(hash,Date.now()).first();
}
