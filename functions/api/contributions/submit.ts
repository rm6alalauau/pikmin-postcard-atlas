// Cloudflare Pages Function: /api/contributions/submit
// 處理前端的 multipart/form-data，上傳多圖至 Discord CDN，並寫入 Supabase contributions 表

export async function onRequestPost(context: any) {
  const { request, env } = context;

  try {
    const formData = await request.formData();
    const name = formData.get('name') as string;
    const description = (formData.get('description') as string) || '';
    const latitudeStr = formData.get('latitude') as string | null;
    const longitudeStr = formData.get('longitude') as string | null;
    const countryCode = (formData.get('country_code') as string) || null;
    
    // 取得所有上傳的檔案
    const files: File[] = [];
    for (const [key, value] of formData.entries()) {
      if (key === 'files' && value instanceof File) {
        files.push(value);
      }
    }

    if (!name || files.length === 0) {
      return new Response(JSON.stringify({ error: '名稱與至少一張圖片為必填' }), { status: 400 });
    }

    const latitude = latitudeStr ? parseFloat(latitudeStr) : null;
    const longitude = longitudeStr ? parseFloat(longitudeStr) : null;

    // 1. 從 Header 讀取授權 Token 並解析出 user_id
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
        return new Response(JSON.stringify({ error: '無效的登入憑證' }), { status: 401 });
      }
    }

    if (!userId) {
      // 測試模式：暫時允許未登入測試
      userId = 'anonymous-test';
    }

    // 2. 上傳至 Discord
    const discordWebhookUrl = env.DISCORD_WEBHOOK_URL;
    let uploadedUrls: string[] = [];

    if (discordWebhookUrl) {
      const discordFormData = new FormData();
      
      const embed: any = {
        title: `🗺️ 新的明信片貢獻：${name}`,
        description: description || '無補充說明',
        color: 3066993, // 綠色
        fields: [
          { name: '提交者', value: userId, inline: false },
        ],
        timestamp: new Date().toISOString(),
      };

      if (latitude !== null && longitude !== null) {
        embed.fields.push({
          name: '座標位置',
          value: `[Google Maps](https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}) (${latitude}, ${longitude})`,
          inline: false
        });
      } else {
        embed.fields.push({ name: '座標位置', value: '未提供', inline: false });
      }

      // 將圖片附加到 Discord payload 中
      files.forEach((file, index) => {
        discordFormData.append(`file[${index}]`, file, file.name);
      });

      discordFormData.append('payload_json', JSON.stringify({
        embeds: [embed],
        flags: 4096 // 靜音推播
      }));

      const discordUrl = discordWebhookUrl.includes('?') 
        ? `${discordWebhookUrl}&wait=true` 
        : `${discordWebhookUrl}?wait=true`;
        
      const discordRes = await fetch(discordUrl, {
        method: 'POST',
        body: discordFormData,
      });

      if (discordRes.ok) {
        const discordData = await discordRes.json() as any;
        // 收集所有上傳成功的圖片 URL
        if (discordData.attachments && discordData.attachments.length > 0) {
          uploadedUrls = discordData.attachments.map((a: any) => a.url);
        }
      } else {
        console.error('Discord webhook failed', await discordRes.text());
        return new Response(JSON.stringify({ error: '圖片上傳失敗' }), { status: 500 });
      }
    } else {
      console.warn('Discord Webhook URL not configured');
      return new Response(JSON.stringify({ error: '伺服器設定錯誤' }), { status: 500 });
    }

    if (userId === 'anonymous-test') {
      return new Response(JSON.stringify({ 
        success: true, 
        contribution_id: 'dummy',
        message: '【預覽模式】感謝您的貢獻！目前為測試狀態，圖檔已送至Discord但不寫入資料庫。' 
      }), {
        status: 200, 
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 3. 寫入 Supabase contributions 表
    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "https://kisjsstuviuljervosuc.supabase.co";
    const supabaseKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_EnMfQ0rQyTnCx8ncCLTDLA_AEvulyUk";
    
    const dbRes = await fetch(`${supabaseUrl}/rest/v1/contributions`, {
      method: 'POST',
      headers: {
        'apikey': supabaseKey,
        'Authorization': authHeader, // 用使用者的 Token 以符合 RLS
        'Content-Type': 'application/json',
        'Prefer': 'return=representation' // Return the inserted row
      },
      body: JSON.stringify({
        user_id: userId,
        name,
        description,
        latitude,
        longitude,
        country_code: countryCode,
        image_urls: uploadedUrls,
        status: 'pending'
      })
    });

    if (!dbRes.ok) {
      console.error('Supabase error', await dbRes.text());
      return new Response(JSON.stringify({ error: '寫入資料庫失敗' }), { status: 500 });
    }

    const insertedData = await dbRes.json();
    const contributionId = insertedData.length > 0 ? insertedData[0].id : null;

    return new Response(JSON.stringify({ 
      success: true, 
      contribution_id: contributionId,
      message: '感謝您的貢獻！審核通過後將加入地圖。' 
    }), {
      status: 200, 
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Contribution Submit API error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
}
