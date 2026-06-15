// Cloudflare Pages Function: /api/feedback
// 處理來自前端的 multipart/form-data，並轉發給 Discord 與 Supabase。

// 簡易記憶體防頻繁限制 (以 Edge 節點為範圍，預防短時間連續轟炸)
interface RateLimitData {
  lastSubmitTime: number;
  submissionsToday: number;
  date: string;
}
const RATE_LIMIT_MAP = new Map<string, RateLimitData>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 限制 1 分鐘內 1 次

export async function onRequestPost(context: any) {
  const { request, env } = context;

  // 取得使用者 IP (Cloudflare 特有 Header)
  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
  const today = new Date().toDateString();
  let isSilent = false;

  // 檢查頻率限制
  if (clientIp !== 'unknown') {
    const data = RATE_LIMIT_MAP.get(clientIp);
    if (data) {
      if (Date.now() - data.lastSubmitTime < RATE_LIMIT_WINDOW_MS) {
        return new Response(JSON.stringify({ 
          error: '您傳送回報的速度太快了，請休息一下（1分鐘後再試）！' 
        }), { 
          status: 429, 
          headers: { 'Content-Type': 'application/json' } 
        });
      }
      if (data.date === today) {
        isSilent = true; // 同一天已經回報過，設定為靜音
      }
    }
  }

  try {
    const formData = await request.formData();
    const type = formData.get('type') as string;
    const content = formData.get('content') as string;
    const contactEmail = formData.get('contactEmail') as string | null;
    const file = formData.get('file') as File | null;
    
    // 從 Header 讀取授權 Token 並解析出 user_id
    const authHeader = request.headers.get('Authorization') || '';
    let userId = null;
    if (authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.split(' ')[1];
        let base64Url = token.split('.')[1];
        let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const pad = base64.length % 4;
        if (pad) {
          base64 += new Array(5 - pad).join('=');
        }
        const payload = JSON.parse(atob(base64));
        if (payload) {
          userId = payload.sub || payload.id;
        }
      } catch (e) {
        console.error('JWT Decode Error:', String(e));
        // fallback to authHeader truthy value just to mark it as not visitor
        userId = 'JWT-ERROR-BUT-HAS-TOKEN';
      }
    }
    
    const discordWebhookUrl = env.DISCORD_WEBHOOK_URL;
    if (!discordWebhookUrl) {
      return new Response(JSON.stringify({ error: 'Webhook URL not configured on server' }), { 
        status: 500, headers: { 'Content-Type': 'application/json' }
      });
    }

    // 1. 準備打給 Discord 的資料
    const discordFormData = new FormData();
    
    let color = 3447003; // 其他 (藍)
    if (type === '錯誤回報') color = 16711680; // 紅
    if (type === '缺漏明信片') color = 16753920; // 橘
    if (type === '功能建議') color = 65280; // 綠

    const embed: any = {
      title: `📬 新回報單：${type}`,
      description: content.length > 2000 ? content.slice(0, 2000) + '...' : content,
      color: color,
      fields: [
        { name: '聯絡信箱', value: contactEmail || '未提供', inline: true },
        { name: '發送者', value: userId ? (userId === 'JWT-ERROR-BUT-HAS-TOKEN' ? '📝 登入中 (Token 無法解析)' : `📝 已登入`) : '👻 訪客', inline: true },
      ],
      timestamp: new Date().toISOString(),
    };

    if (file && file.size > 0 && file.name) {
      embed.image = { url: `attachment://${file.name}` };
      discordFormData.append('file[0]', file, file.name);
    }

    const payloadData: any = {
      embeds: [embed]
    };
    if (isSilent) {
      payloadData.flags = 4096; // Discord 靜音推播 (Suppress Notifications)
    }

    discordFormData.append('payload_json', JSON.stringify(payloadData));

    // ?wait=true 可以取回附檔 CDN 網址
    const discordUrl = discordWebhookUrl.includes('?') 
      ? `${discordWebhookUrl}&wait=true` 
      : `${discordWebhookUrl}?wait=true`;
      
    const discordRes = await fetch(discordUrl, {
      method: 'POST',
      body: discordFormData,
    });

    if (!discordRes.ok) {
      return new Response(JSON.stringify({ error: 'Failed to send to Discord' }), { status: 500 });
    }

    const discordData = await discordRes.json() as any;
    let discordImageUrl = null;
    
    // Discord 有時候會把內嵌圖片展開到 embeds.image.url，有時候放在 attachments 裡
    if (discordData.attachments && discordData.attachments.length > 0) {
      discordImageUrl = discordData.attachments[0].url;
    } else if (discordData.embeds && discordData.embeds.length > 0 && discordData.embeds[0].image) {
      discordImageUrl = discordData.embeds[0].image.url;
    }

    // 將 JWT error flag 過濾掉，避免存進 DB 報錯
    const finalUserId = userId === 'JWT-ERROR-BUT-HAS-TOKEN' ? null : userId;

    // 2. 存入 Supabase Database (透過 Supabase REST API)
    // 預先帶入公開的 Key 以防 Edge 環境變數未被設定 (因為 NEXT_PUBLIC 只有在 bundle 時打進去)
    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "https://kisjsstuviuljervosuc.supabase.co";
    const supabaseKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_EnMfQ0rQyTnCx8ncCLTDLA_AEvulyUk";
    
    if (supabaseUrl && supabaseKey) {
      const headers: Record<string, string> = {
        'apikey': supabaseKey,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      };
      
      if (authHeader) {
        headers['Authorization'] = authHeader;
      } else {
        headers['Authorization'] = `Bearer ${supabaseKey}`;
      }

      const dbRes = await fetch(`${supabaseUrl}/rest/v1/feedbacks`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          user_id: finalUserId,
          type,
          content,
          contact_email: contactEmail || null,
          discord_image_url: discordImageUrl,
          status: '處理中',
        })
      });

      if (!dbRes.ok) {
        console.error('Supabase error', await dbRes.text());
        // 不回傳失敗，至少 Discord 已經收到了。可以回報半成功。
      }
    }

    // 成功送出後，紀錄最後時間與當天次數
    if (clientIp !== 'unknown') {
      const data = RATE_LIMIT_MAP.get(clientIp);
      if (data && data.date === today) {
        data.lastSubmitTime = Date.now();
        data.submissionsToday += 1;
      } else {
        RATE_LIMIT_MAP.set(clientIp, {
          lastSubmitTime: Date.now(),
          submissionsToday: 1,
          date: today,
        });
      }

      // 定期清理舊的 IP (避免記憶體持續增長)
      if (RATE_LIMIT_MAP.size > 1000) {
        RATE_LIMIT_MAP.clear();
      }
    }

    return new Response(JSON.stringify({ success: true, message: '已收到您的回報！' }), {
      status: 200, 
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('Feedback API error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
}
