import QRCode from "qrcode";

/** QR code des cartes de partage : 240 px, noir sur blanc. */
export function homeQrDataUri(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
    color: { dark: "#0a0a12", light: "#ffffff" },
  });
}
