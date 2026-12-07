import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import { CtaBand, Icons, InfoShell, PageHero, QUOTE_HREF } from "@/components/info/InfoParts";
import InfoForm from "@/components/info/InfoForm";
import DielineShowcase from "@/components/info/DielineShowcase";
import { DIELINES, dielineUrl } from "@/lib/dielines";
import "@/styles/dielines.css";

export const metadata: Metadata = withSeo("/free-dieline-templates/", {
  alternates: { canonical: "/free-dieline-templates/" },
  title: "Free Dieline Templates For Custom Boxes | Pack Legacy",
  description: "Download free, tested dieline templates for mailer, shipping, pillow, two-piece, tuck end, auto lock, snap lock, cereal and pizza boxes.",
});


const templates = Object.values(DIELINES);

export default function DielinesPage() {
  return (
    <InfoShell>
      <PageHero
        path="/free-dieline-templates/"
        crumb="Free Dieline Templates"
        eyebrow="Free dieline templates"
        title={<>Get Free Dieline Templates <em>For Custom boxes</em></>}
        lead="Dieline templates play an important role in manufacturing your custom packaging boxes. Download your desired box dieline template and start designing your own box."
        media={<DielineShowcase />}
      >
        <div className="ip-form-card" style={{ marginTop: 28, maxWidth: 680 }}>
          <h2>Get Free Dieline</h2>
          <p>Choose a style and tell us your size. We will email a dieline made for your box.</p>
          <InfoForm
            formName="dieline"
            submitLabel="Get a Dieline"
            fields={[
              { type: "email", name: "email", label: "Email", required: true, autoComplete: "email" },
              { type: "select", name: "dieline", label: "Select dieline", required: true, options: templates.map((t) => t.name) },
              { type: "textarea", name: "message", label: "Message", placeholder: "Box size (L × W × D), unit, and anything else..." },
            ]}
          />
        </div>
      </PageHero>

      <section className="ip-section" aria-labelledby="dl-h">
        <div className="ip-wrap">
          <div className="ip-head">
            <p className="ip-eyebrow">Download</p>
            <h2 id="dl-h">Download Free Dieline Templates</h2>
            <p className="ip-lead">Please note: All of the dieline templates given below are accurate and tested by our design experts.</p>
          </div>
          <ul className="ip-grid-3">
            {templates.map((t) => (
              <li className="ip-card ip-card-hover ip-die" key={t.name}>
                <div className="ip-die-img"><img src={t.img} alt={`${t.name} dieline template`} width={480} height={360} loading="lazy" /></div>
                <div className="ip-die-body">
                  <span className="ip-die-tag">PDF template</span>
                  <h3>{t.name} Template</h3>
                  <p>{t.text}</p>
                  <div className="ip-die-actions">
                    <a className="ip-btn ip-btn-green ip-btn-sm" href={dielineUrl(t)} download>
                      <Icons.download size={16} /> Download
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="ip-section ip-band" aria-labelledby="tips-h">
        <div className="ip-wrap">
          <div className="ip-head ip-head-center">
            <p className="ip-eyebrow">Artwork tips</p>
            <h2 id="tips-h">Get your file print-ready.</h2>
          </div>
          <div className="ip-grid-4">
            {[
              { t: "Use CMYK", d: "Set your document to CMYK so printed colors match what you expect." },
              { t: "300 DPI or more", d: "Keep images at 300 DPI or higher to avoid blurry print." },
              { t: "Keep the bleed", d: "Extend artwork past the cut line so no white edges show." },
              { t: "Mind the safe zone", d: "Keep text and logos inside the safe line, away from folds." },
            ].map((c) => (
              <div className="ip-card ip-value" key={c.t}>
                <span className="ip-icon-badge"><Icons.check /></span>
                <h3>{c.t}</h3>
                <p>{c.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <CtaBand title="Want us to handle the design?" text="Our design support is free. Send your logo and ideas, and we will place them on the dieline for you." primary={{ label: "Get a free quote", href: QUOTE_HREF }} />
    </InfoShell>
  );
}
