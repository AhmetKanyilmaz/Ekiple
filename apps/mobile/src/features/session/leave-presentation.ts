const successFragments = ["gönderildi", "eklendi", "çekildi", "iptal edildi"];

export function isLeaveSuccessMessage(message: string) {
  return successFragments.some((fragment) => message.includes(fragment));
}
