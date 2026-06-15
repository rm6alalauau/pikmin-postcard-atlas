export async function onRequestDelete(context: any) {
  const { request, env } = context;

  try {
    const url = new URL(request.url);
    const feedbackId = url.searchParams.get('id');

    if (!feedbackId) {
      return new Response(JSON.stringify({ error: 'Missing feedback id' }), { status: 400 });
    }

    // 驗證 JWT Token
    const authHeader = request.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    let userId = null;
    try {
      const token = authHeader.split(' ')[1];
      let base64Url = token.split('.')[1];
      let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const pad = base64.length % 4;
      if (pad) {
        base64 += new Array(5 - pad).join('=');
      }
      const payload = JSON.parse(atob(base64));
      userId = payload.sub || payload.id;
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Invalid Token' }), { status: 401 });
    }

    if (!userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "https://kisjsstuviuljervosuc.supabase.co";
    const supabaseKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_EnMfQ0rQyTnCx8ncCLTDLA_AEvulyUk";

    // 1. 確保該 feedback 是當前使用者的，且狀態為「處理中」
    const getRes = await fetch(`${supabaseUrl}/rest/v1/feedbacks?id=eq.${feedbackId}&select=user_id,status`, {
      method: 'GET',
      headers: {
        'apikey': supabaseKey,
        'Authorization': authHeader,
      }
    });

    if (!getRes.ok) {
      return new Response(JSON.stringify({ error: 'Failed to fetch feedback' }), { status: 500 });
    }

    const data = await getRes.json() as any[];
    if (data.length === 0) {
      return new Response(JSON.stringify({ error: 'Feedback not found' }), { status: 404 });
    }

    const feedback = data[0];
    if (feedback.user_id !== userId) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 });
    }
    if (feedback.status !== '處理中') {
      return new Response(JSON.stringify({ error: 'Cannot delete processed feedback' }), { status: 400 });
    }

    const supabaseServiceKey = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseServiceKey) {
      return new Response(JSON.stringify({ error: 'Server config error: missing service key' }), { status: 500 });
    }

    // 2. 執行刪除 (使用 Service Role Key 來繞過 RLS policy 限制，因為我們已經在上面驗證過權限了)
    const delRes = await fetch(`${supabaseUrl}/rest/v1/feedbacks?id=eq.${feedbackId}`, {
      method: 'DELETE',
      headers: {
        'apikey': supabaseServiceKey,
        'Authorization': `Bearer ${supabaseServiceKey}`,
      }
    });

    if (!delRes.ok) {
      return new Response(JSON.stringify({ error: 'Failed to delete feedback' }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('Delete Feedback error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
}
