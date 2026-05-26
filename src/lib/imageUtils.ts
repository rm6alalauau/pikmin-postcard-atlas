/**
 * Google Photos (lh3.googleusercontent.com) 圖片 URL 縮放工具
 * 
 * 原始 URL 格式: https://lh3.googleusercontent.com/xxxx
 * 加上參數後:    https://lh3.googleusercontent.com/xxxx=s200
 * 
 * 支援的參數:
 *   =s{N}    正方形區域（fit 模式）
 *   =w{N}    指定寬度
 *   =s{N}-c  正方形（裁切模式，適合頭像/縮圖）
 */

/**
 * 為 Google Photos URL 加上縮放參數，大幅降低圖片大小
 * 非 Google Photos URL 原樣返回
 */
export function resizeGoogleImage(url: string, size: number, crop = false): string {
  if (!url || !url.includes('lh3.googleusercontent.com')) return url;
  
  // 移除已有的尺寸參數（若有）
  const cleanUrl = url.replace(/=[swh]\d+(-[a-z])*$/, '');
  
  return crop ? `${cleanUrl}=s${size}-c` : `${cleanUrl}=s${size}`;
}

/**
 * 根據顯示用途取得適當大小的圖片 URL
 * 使用 2x 解析度以支援 Retina 螢幕
 */
export function thumbnailUrl(url: string): string {
  // 列表/小頭像用：顯示 56px → 請求 112px (2x)
  return resizeGoogleImage(url, 112, true);
}

export function cardUrl(url: string): string {
  // 畫廊卡片用：最大顯示 ~300px → 請求 600px (2x)
  return resizeGoogleImage(url, 600);
}

export function heroUrl(url: string): string {
  // 詳情 Modal 大圖用：最大顯示 ~560px → 請求 800px
  return resizeGoogleImage(url, 800);
}
