import { NextRequest, NextResponse } from "next/server";
import { TwitterApi } from "twitter-api-v2";
import fs from "fs";
import path from "path";

function getClient() {
  return new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
}

/** GET — ツイートメトリクス取得 */
export async function GET(req: NextRequest) {
  const tweetId = req.nextUrl.searchParams.get("tweetId");
  if (!tweetId) {
    return NextResponse.json({ error: "tweetId required" }, { status: 400 });
  }
  try {
    const client = getClient();
    const tweet = await client.v2.singleTweet(tweetId, {
      "tweet.fields": ["public_metrics", "created_at"],
    });
    return NextResponse.json(tweet.data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/** POST — ツイート投稿（テキスト + 画像対応） */
export async function POST(req: NextRequest) {
  const { text, imagePath, imagePaths, quoteTweetId } = await req.json();
  if (!text) {
    return NextResponse.json({ error: "text required" }, { status: 400 });
  }

  try {
    const client = getClient();

    // 画像パスを統合（最大4枚）
    const allPaths: string[] = [];
    if (imagePaths && Array.isArray(imagePaths)) {
      allPaths.push(...imagePaths);
    } else if (imagePath) {
      allPaths.push(imagePath);
    }
    const validPaths = allPaths.slice(0, 4);

    // 画像がある場合: ファイル存在確認 → アップロード → 投稿
    if (validPaths.length > 0) {
      const missing = validPaths.filter((p) => !fs.existsSync(path.resolve(p)));
      if (missing.length > 0) {
        return NextResponse.json(
          { error: `ファイルが見つかりません: ${missing.join(", ")}` },
          { status: 404 }
        );
      }

      const mediaIds = await Promise.all(
        validPaths.map((p) =>
          client.v1.uploadMedia(path.resolve(p), { mimeType: "image/png" })
        )
      );

      const tweetPayload: Record<string, unknown> = {
        text,
        media: { media_ids: mediaIds },
      };
      if (quoteTweetId) tweetPayload.quote_tweet_id = quoteTweetId;

      const tweet = await client.v2.tweet(tweetPayload);
      return NextResponse.json({ ok: true, id: tweet.data.id });
    }

    // テキストのみ投稿
    const tweetPayload: Record<string, unknown> = { text };
    if (quoteTweetId) tweetPayload.quote_tweet_id = quoteTweetId;

    const tweet = await client.v2.tweet(tweetPayload);
    return NextResponse.json({ ok: true, id: tweet.data.id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
