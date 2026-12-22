"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CheckCircle2, Eye, ImagePlus, RefreshCw, Sparkles } from "lucide-react";

type AdTemplate = { id: string; name: string; description: string; enabled: boolean; isDefault: boolean };
type Props = { businessName: string; templateId: string; disabled?: boolean; onTemplateChange: (templateId: string) => void; onCreativeReady: (url: string, templateId: string) => void };

const templateCopy: Record<string, { headline: string; offer: string; cta: string }> = {
  "hero-sale": { headline: "A GREAT DEAL IS HERE", offer: "Discover the offer", cta: "SHOP NOW" },
  "brand-spotlight": { headline: "MEET YOUR NEW FAVOURITE", offer: "Quality you can trust", cta: "EXPLORE NOW" },
  "seasonal-event": { headline: "CELEBRATE WITH SOMETHING SPECIAL", offer: "Seasonal offers inside", cta: "DISCOVER DEALS" }
};

export default function AdvertisingTemplateStudio({ businessName, templateId: selectedTemplateId, disabled = false, onTemplateChange, onCreativeReady }: Props) {
  const [templates, setTemplates] = useState<AdTemplate[]>([]);
  const [templateId, setTemplateId] = useState(selectedTemplateId);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [headline, setHeadline] = useState("");
  const [offer, setOffer] = useState("");
  const [cta, setCta] = useState("SHOP NOW");
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/advertising/templates", { cache: "no-store" }).then(r => r.json()).then(payload => {
      if (!active) return;
      const items = Array.isArray(payload.templates) ? payload.templates as AdTemplate[] : [];
      setTemplates(items);
    }).catch(() => setProblem("Templates could not be loaded. Refresh and try again."));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setTemplateId(selectedTemplateId);
  }, [selectedTemplateId]);

  useEffect(() => {
    if (templates.length === 0) return;
    const selected = templates.find(item => item.id === selectedTemplateId);
    const preferred = selected || templates.find(item => item.isDefault) || templates[0];
    if (!preferred) return;
    if (!selected) onTemplateChange(preferred.id);
    setTemplateId(preferred.id);
    setHeadline(current => current || templateCopy[preferred.id]?.headline || "DISCOVER MORE");
    setOffer(current => current || templateCopy[preferred.id]?.offer || "Shop Kejetia Market");
    setCta(current => current || templateCopy[preferred.id]?.cta || "SHOP NOW");
  }, [templates, selectedTemplateId, onTemplateChange]);

  const drawPreview = useCallback((source: HTMLImageElement) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const width = 1200, height = 628;
    canvas.width = width; canvas.height = height;
    const seasonal = templateId === "seasonal-event";
    const spotlight = templateId === "brand-spotlight";
    context.fillStyle = seasonal ? "#9f1025" : spotlight ? "#fffaf4" : "#f45a00";
    context.fillRect(0, 0, width, height);
    const imageX = spotlight ? 560 : 510;
    const imageW = width - imageX;
    const scale = Math.max(imageW / source.naturalWidth, height / source.naturalHeight);
    const drawW = source.naturalWidth * scale, drawH = source.naturalHeight * scale;
    context.save(); context.beginPath(); context.rect(imageX, 0, imageW, height); context.clip();
    context.drawImage(source, imageX + (imageW - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    context.restore();
    const gradient = context.createLinearGradient(0, 0, imageX + 80, 0);
    gradient.addColorStop(0, seasonal ? "#8e0920" : spotlight ? "#fffaf4" : "#f45a00");
    gradient.addColorStop(1, seasonal ? "rgba(142,9,32,0.92)" : spotlight ? "rgba(255,250,244,0.96)" : "rgba(244,90,0,0.95)");
    context.fillStyle = gradient; context.fillRect(0, 0, imageX + 80, height);
    context.fillStyle = seasonal ? "#ffe3a6" : spotlight ? "#f45a00" : "#fff";
    context.font = "700 23px Arial"; context.fillText("KEJETIA MARKET", 58, 72);
    context.font = "900 53px Arial";
    const words = headline.trim().toUpperCase().split(/\s+/);
    let line = "", y = 220;
    for (const word of words) {
      const next = line ? line + " " + word : word;
      if (context.measureText(next).width > 420 && line) { context.fillText(line, 58, y); y += 62; line = word; }
      else line = next;
    }
    if (line && y < 430) context.fillText(line, 58, y);
    context.font = "600 28px Arial"; context.fillText(offer.slice(0, 46), 58, Math.min(y + 62, 480));
    context.fillStyle = seasonal ? "#ffe3a6" : "#fff";
    context.beginPath(); context.roundRect(58, 510, 270, 66, 33); context.fill();
    context.fillStyle = seasonal ? "#8e0920" : "#d94d00"; context.font = "800 24px Arial";
    context.fillText(cta.trim().toUpperCase().slice(0, 24), 86, 551);
    if (businessName.trim()) { context.font = "600 17px Arial"; context.fillStyle = seasonal ? "#ffe3a6" : spotlight ? "#4b5563" : "#fff"; context.fillText(businessName.trim().slice(0, 42), 58, 602); }
    setImageUrl(canvas.toDataURL("image/jpeg", 0.92));
  }, [templateId, headline, offer, cta, businessName]);

  useEffect(() => {
    if (!previewImageRef.current) return;
    drawPreview(previewImageRef.current);
  }, [drawPreview]);

  async function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size < 1 || file.size > 8 * 1024 * 1024) {
      setProblem("Choose a JPEG, PNG or WebP image up to 8 MB."); return;
    }
    setSourceFile(file); setAccepted(false); setNotice(""); setProblem(""); onCreativeReady("", templateId);
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => { previewImageRef.current = image; drawPreview(image); URL.revokeObjectURL(url); };
    image.onerror = () => { URL.revokeObjectURL(url); setProblem("This image could not be previewed. Choose another image."); };
    image.src = url;
  }

  async function regenerate() {
    if (!sourceFile || !templateId) { setProblem("Choose an enabled template and upload an image first."); return; }
    setBusy(true); setProblem(""); setNotice(""); setAccepted(false);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read image")); reader.onerror = () => reject(new Error("Could not read image")); reader.readAsDataURL(sourceFile);
      });
      const comma = dataUrl.indexOf(",");
      const response = await fetch("/api/advertising/template-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templateId, mimeType: sourceFile.type, imageBase64: dataUrl.slice(comma + 1) }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.imageBase64) throw new Error(payload.error || "Image regeneration failed.");
      const generated = new window.Image();
      await new Promise<void>((resolve, reject) => { generated.onload = () => resolve(); generated.onerror = () => reject(new Error("Kejetia AI Assist returned an image that could not be previewed.")); generated.src = `data:${payload.mimeType || "image/png"};base64,${payload.imageBase64}`; });
      previewImageRef.current = generated; drawPreview(generated);
      setNotice("Kejetia AI Assist prepared an adapted image. Review the fixed-layout banner, edit the text, or upload a different photo.");
    } catch (error) { setProblem(error instanceof Error ? error.message : "Image regeneration failed. Your original upload is still available."); }
    finally { setBusy(false); }
  }

  async function acceptBanner() {
    const canvas = canvasRef.current;
    if (!canvas || !previewImageRef.current || !templateId) { setProblem("Generate or preview an image before accepting the banner."); return; }
    setBusy(true); setProblem(""); setNotice("");
    try {
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Could not render banner")), "image/jpeg", 0.92));
      const form = new FormData(); form.append("file", new File([blob], "kejetia-ad-banner.jpg", { type: "image/jpeg" }));
      const response = await fetch("/api/uploads", { method: "POST", headers: { "x-upload-purpose": "campaign" }, body: form });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.url !== "string" || !payload.url.startsWith("https://")) throw new Error(payload.error || "Could not save the banner. Try again.");
      onCreativeReady(payload.url, templateId); setAccepted(true); setNotice("Banner accepted and securely uploaded. You can still change the image or text before submitting your campaign.");
    } catch (error) { setProblem(error instanceof Error ? error.message : "Banner upload failed."); }
    finally { setBusy(false); }
  }

  return <section className="dashboard-card" style={{ padding: 16, marginTop: 8 }}>
    <div className="card-heading"><Sparkles /><div><h3 style={{ margin: 0 }}>AI promotional banner studio</h3><p>Choose an enabled fixed template, upload a product photo, then preview and approve the final banner.</p></div></div>
    <label className="field-label">Professional template<select value={templateId} onChange={event => { const id = event.target.value; setTemplateId(id); onTemplateChange(id); setHeadline(templateCopy[id]?.headline || "DISCOVER MORE"); setOffer(templateCopy[id]?.offer || "Shop Kejetia Market"); setCta(templateCopy[id]?.cta || "SHOP NOW"); setAccepted(false); onCreativeReady("", id); }} disabled={disabled || busy || templates.length === 0}>{templates.map(item => <option key={item.id} value={item.id}>{item.name}{item.isDefault ? " · Default" : ""}</option>)}</select></label>
    <p className="muted-copy">{templates.find(item => item.id === templateId)?.description || "No advertising templates are currently enabled. Contact the platform team."} The layout, typography, spacing and canvas dimensions are locked for consistent display.</p>
    <label className="field-label">Upload product or campaign image <input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} disabled={disabled || busy} /><small className="muted-copy">JPEG, PNG or WebP, up to 8 MB. You can upload another image at any time.</small></label>
    <div className="form-grid">
      <label className="field-label">Headline <input value={headline} onChange={event => { setHeadline(event.target.value.slice(0, 70)); setAccepted(false); onCreativeReady("", templateId); }} maxLength={70} disabled={disabled || busy} /></label>
      <label className="field-label">Offer / supporting text <input value={offer} onChange={event => { setOffer(event.target.value.slice(0, 90)); setAccepted(false); onCreativeReady("", templateId); }} maxLength={90} disabled={disabled || busy} /></label>
    </div>
    <label className="field-label">Call-to-action <select value={cta} onChange={event => { setCta(event.target.value); setAccepted(false); onCreativeReady("", templateId); }} disabled={disabled || busy}><option>SHOP NOW</option><option>EXPLORE NOW</option><option>DISCOVER DEALS</option><option>LEARN MORE</option><option>VIEW COLLECTION</option></select></label>
    <div className="advertise-creative-preview" style={{ background: "#FFF4ED", padding: 8 }}>
      {imageUrl ? <Image src={imageUrl} alt="Live preview of the fixed-layout promotional banner" width={1200} height={628} unoptimized style={{ display: "block", width: "100%", height: "auto", borderRadius: 8 }} /> : <div style={{ padding: 32, textAlign: "center" }}><ImagePlus size={32} /><p>Upload an image to preview your banner.</p></div>}
      <canvas ref={canvasRef} width={1200} height={628} style={{ display: "none" }} />
    </div>
    {problem && <p className="form-message form-error" role="alert">{problem}</p>}
    {notice && <p className="form-message" role="status">{notice}</p>}
    <div className="form-grid">
      <button type="button" className="button" onClick={() => void regenerate()} disabled={disabled || busy || !sourceFile || !templateId}><RefreshCw size={16} />{busy ? "Working…" : "Regenerate with Kejetia AI Assist"}</button>
      <button type="button" className="button button-primary" onClick={() => void acceptBanner()} disabled={disabled || busy || !imageUrl}><CheckCircle2 size={16} />{accepted ? "Banner accepted" : "Accept banner preview"}</button>
    </div>
    <p className="muted-copy"><Eye size={14} style={{ display: "inline", verticalAlign: "text-bottom" }} /> Accepting uploads the composed banner for your campaign draft; it does not publish the ad. You may re-upload or regenerate before submitting for review.</p>
  </section>;
}
