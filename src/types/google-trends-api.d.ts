declare module "google-trends-api" {
  interface Options {
    keyword?: string;
    startTime?: Date;
    endTime?: Date;
    geo?: string;
    hl?: string;
    category?: number;
  }
  export function interestOverTime(options: Options): Promise<string>;
  export function dailyTrends(options: { geo: string }): Promise<string>;
  export function realTimeTrends(options: { geo: string; category: string }): Promise<string>;
}
