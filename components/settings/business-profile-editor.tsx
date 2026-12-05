"use client";

import { categories } from "@/app/app/settings/types";
import { Required } from "@/app/app/settings/utils";

interface BusinessProfileEditorProps {
  name: string;
  setName: (val: string) => void;
  category: string;
  setCategory: (val: string) => void;
  description: string;
  setDescription: (val: string) => void;
  phone: string;
  setPhone: (val: string) => void;
  email: string;
  setEmail: (val: string) => void;
  website: string;
  setWebsite: (val: string) => void;
  logoUrl: string;
  setLogoUrl: (val: string) => void;
  businessPhoneError: boolean;
  websiteError: boolean;
}

export function BusinessProfileEditor({
  name, setName, category, setCategory, description, setDescription,
  phone, setPhone, email, setEmail, website, setWebsite,
  logoUrl, setLogoUrl,
  businessPhoneError, websiteError
}: BusinessProfileEditorProps) {
  function handleLogoFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 128;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setLogoUrl(canvas.toDataURL("image/png"));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }
  return (
    <section className="foundation-section">
      <header>
        <div>
          <span className="app-eyebrow">{category === "Healthcare" ? "CLINIC & COMPANY PROFILE" : "BUSINESS & COMPANY PROFILE"}</span>
          <h2>{category === "Healthcare" ? "Clinic brand and public identity" : "Tell Synthycon how your business operates"}</h2>
          <p style={{ fontSize: "13px", color: "#64748b", marginTop: "4px" }}>
            This is your patient-facing organization identity ({category === "Healthcare" ? "Clinic/Hospital Name, Helpline, and Website" : "Company Name, Helpline, and Website"}) displayed at the top of booking pages, WhatsApp greetings, and receipts.
          </p>
        </div>
        <span className="section-status">Patient-facing</span>
      </header>
      <p className="required-note"><Required /> Required for clinic booking and customer communications.</p>
      <div className="form-grid">
        <label>
          {category === "Healthcare" ? "Clinic / Hospital name" : "Business name"}<Required />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={category === "Healthcare" ? "Neoclinic Multispeciality" : "Business Name"} required minLength={2} aria-invalid={!name.trim()} />
          <small className="field-help">Appears as the main brand title on WhatsApp and the booking portal.</small>
        </label>
        <label>
          Category<Required />
          <select value={category} onChange={(e) => setCategory(e.target.value)} required>
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="wide">
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What do you offer and who do you serve?" />
        </label>
        <label>
          Business phone<Required />
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98315 82626" required aria-invalid={Boolean(businessPhoneError)} />
          {businessPhoneError && <small className="field-error">Use 8–15 digits; you may include +, spaces, brackets or hyphens.</small>}
        </label>
        <label>
          Business email<Required />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="care@business.com" required aria-invalid={!email.trim()} />
        </label>
        <label className="wide">
          Website
          <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://yourbusiness.com" aria-invalid={Boolean(websiteError)} />
          {websiteError && <small className="field-error">Enter the full address, for example https://yourbusiness.com.</small>}
        </label>
        <div className="wide" id="company-logo">
          <span style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#1e293b", marginBottom: "6px" }}>
            Company Logo (White-Label Workspace Icon)
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Company logo" style={{ width: "44px", height: "44px", objectFit: "contain", borderRadius: "10px", border: "1px solid #cbd5e1", background: "#fff", padding: "3px" }} />
            ) : (
              <span style={{ width: "44px", height: "44px", display: "grid", placeItems: "center", borderRadius: "10px", background: "linear-gradient(135deg,#087fb9,#18bfc5)", color: "#fff", fontWeight: 700, fontSize: "16px" }}>
                {(name || "S").trim().charAt(0).toUpperCase()}
              </span>
            )}
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 14px", borderRadius: "10px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>
              Upload logo (PNG/JPG/SVG)
              <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handleLogoFile(e.target.files?.[0])} />
            </label>
            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl("")}
                style={{ padding: "8px 12px", borderRadius: "10px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
              >
                Remove
              </button>
            )}
          </div>
          <small className="field-help">Shown in the left workspace card so your team sees your own brand. Click Save business setup below after uploading.</small>
        </div>
      </div>
    </section>
  );
}
