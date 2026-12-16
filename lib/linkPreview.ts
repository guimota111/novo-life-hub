// Robôs que abrem um link só para montar a prévia (WhatsApp, iMessage,
// Telegram, Slack…). As rotas de atalho que marcam um hábito por GET (link
// copiado do app) não podem contar essa visita como "tomei creatina/treinei".
const PREVIEW_BOTS = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|slack-imgproxy|discordbot|linkedinbot|skypeuripreview|googlebot|bingbot|applebot|embedly|pinterest|vkshare|redditbot|preview/i;

export function isLinkPreview(userAgent: string | null): boolean {
  return !!userAgent && PREVIEW_BOTS.test(userAgent);
}
