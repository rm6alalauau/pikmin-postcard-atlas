// Cloudflare Pages Function: /api/contributions/submit
// 處理明信片貢獻的多檔上傳

export async function onRequestPost(context: any) {
  const { request, env } = context;

  try {
    const formData = await request.formData();
    const itemsJson = formData.get('items') as string;
    
    if (!itemsJson) {
      return new Response(JSON.stringify({ error: 'Missing items data' }), { status: 400 });
    }

    const items = JSON.parse(itemsJson) as {
      name: string;
      description: string;
      latitude: number | null;
      longitude: number | null;
    }[];

    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const file = formData.get(`file_${i}`) as File | null;
      if (file) files.push(file);
    }

    if (items.length === 0 || files.length !== items.length) {
      return new Response(JSON.stringify({ error: 'Items and files mismatch' }), { status: 400 });
    }

    // 1. 驗證 JWT Token (與原先邏輯相同)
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
        userId = payload.sub || payload.id;
      } catch (e) {}
    }

    if (!userId) {
      userId = 'anonymous-test';
    }

    // 2. 上傳至 Discord
    const discordWebhookUrl = env.DISCORD_WEBHOOK_URL;
    let uploadedAttachments: any[] = [];

    if (discordWebhookUrl) {
      const discordFormData = new FormData();
      const embeds: any[] = [];

      items.forEach((item, index) => {
        const file = files[index];
        // Use a perfectly safe filename for Discord to avoid 400 errors
        const safeFileName = `image${index}.png`;
        
        discordFormData.append(`file[${index}]`, file, safeFileName);

        const embed: any = {
          title: `新的明信片：${item.name}`,
          description: item.description || '無補充說明',
          color: 3066993, // 綠色
          image: { url: `attachment://${safeFileName}` },
          fields: [
            { name: '提交者', value: userId, inline: false },
          ],
          timestamp: new Date().toISOString(),
        };

        if (item.latitude !== null && item.longitude !== null) {
          embed.fields.push({
            name: '座標位置',
            value: `[Google Maps](https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}) (${item.latitude}, ${item.longitude})`,
            inline: false
          });
        } else {
          embed.fields.push({ name: '座標位置', value: '未提供', inline: false });
        }
        embeds.push(embed);
      });

      discordFormData.append('payload_json', JSON.stringify({
        embeds: embeds,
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
        if (discordData.attachments && discordData.attachments.length > 0) {
          // Discord 的 attachments 回傳順序與我們上傳的 file[i] 順序一致
          uploadedAttachments = discordData.attachments;
        }
      } else {
        const errText = await discordRes.text();
        console.error('Discord webhook failed', errText);
        return new Response(JSON.stringify({ error: `圖片上傳失敗: ${errText}` }), { status: 500 });
      }
    } else {
      console.warn('Discord Webhook URL not configured');
      return new Response(JSON.stringify({ error: '伺服器設定錯誤: Discord Webhook URL not configured' }), { status: 500 });
    }

    if (userId === 'anonymous-test') {
      return new Response(JSON.stringify({ 
        success: true, 
        message: `【預覽模式】感謝您的貢獻！目前為測試狀態，${items.length} 張圖檔已送至Discord但不寫入資料庫。` 
      }), {
        status: 200, 
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 3. 寫入 Supabase contributions 表 (多筆)
    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "https://kisjsstuviuljervosuc.supabase.co";
    const supabaseKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_EnMfQ0rQyTnCx8ncCLTDLA_AEvulyUk";
    
    // 建立 rows
    const rowsToInsert = items.map((item, index) => {
      // 尋找對應的 attachment url
      const safeFileName = `image${index}.png`;
      const att = uploadedAttachments.find(a => a.filename === safeFileName);
      const imgUrl = att ? att.url : '';

      return {
        user_id: userId,
        name: item.name,
        description: item.description,
        latitude: item.latitude,
        longitude: item.longitude,
        country_code: null,
        image_urls: [imgUrl],
        status: 'pending'
      };
    });

    const dbRes = await fetch(`${supabaseUrl}/rest/v1/contributions`, {
      method: 'POST',
      headers: {
        'apikey': supabaseKey,
        'Authorization': authHeader,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(rowsToInsert)
    });

    if (!dbRes.ok) {
      const errText = await dbRes.text();
      console.error('Supabase error', errText);
      return new Response(JSON.stringify({ error: `資料庫寫入失敗: ${errText}` }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true, message: `成功送出 ${items.length} 筆貢獻！` }), {
      status: 200, 
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('Contributions API error:', error);
    return new Response(JSON.stringify({ error: `Internal Server Error: ${(error as Error).message}\n${(error as Error).stack}` }), { status: 500 });
  }
}
