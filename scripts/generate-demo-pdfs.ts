import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { createClient } from "@supabase/supabase-js";

interface DemoTemplateSpec {
  slug: string;
  title: string;
  category: string;
  summary: string;
  fields: Array<[string, string]>;
}

const DEMO_TEMPLATES: DemoTemplateSpec[] = [
  {
    slug: "identification",
    title: "Identification Verification Record",
    category: "Identity",
    summary: "Fictional sample identity verification sheet for HireFlow demo review.",
    fields: [
      ["Document Type", "Sample National ID / Passport (Fictional)"],
      ["Organization", "Northstar Industries"],
      ["Reference Code", "NS-ID-DEMO-001"],
      ["Verification Status", "Sample Demo Asset Only"],
    ],
  },
  {
    slug: "resume",
    title: "Candidate Resume (Demo Sample)",
    category: "Hiring",
    summary: "Fictional candidate curriculum vitae prepared for HireFlow onboarding walkthroughs.",
    fields: [
      ["Role Track", "Engineering & Operations"],
      ["Experience", "5+ years full-stack & enterprise delivery"],
      ["Location", "Lahore / Remote (Fictional)"],
      ["Organization", "Northstar Industries"],
    ],
  },
  {
    slug: "offer-letter",
    title: "Offer of Employment Letter",
    category: "Employment",
    summary: "Fictional employment offer summary issued by Northstar Industries HR.",
    fields: [
      ["Employer", "Northstar Industries"],
      ["Employment Type", "Full-Time"],
      ["Probation Period", "90 Days"],
      ["Document Reference", "NS-OFFER-2026-DEMO"],
    ],
  },
  {
    slug: "nda",
    title: "Mutual Non-Disclosure Agreement",
    category: "Legal",
    summary: "Fictional confidentiality and intellectual property acknowledgment for demo use.",
    fields: [
      ["Agreement Title", "Northstar Mutual Confidentiality Agreement"],
      ["Jurisdiction", "Demo Sandbox Policy"],
      ["Execution", "Electronic Acknowledgment (Sample)"],
      ["Document Reference", "NS-NDA-2026-DEMO"],
    ],
  },
  {
    slug: "driving-license",
    title: "Commercial Driving License (Demo)",
    category: "Compliance",
    summary: "Fictional fleet compliance driving license record with expiration tracking.",
    fields: [
      ["License Class", "LTV / Commercial Fleet (Fictional)"],
      ["Issuing Authority", "Demo Transport Authority"],
      ["Tracking", "Subject to 30-day expiry warning"],
      ["Document Reference", "NS-DL-2026-DEMO"],
    ],
  },
  {
    slug: "vehicle-insurance",
    title: "Vehicle Insurance Certificate (Demo)",
    category: "Compliance",
    summary: "Fictional fleet vehicle insurance policy summary for compliance testing.",
    fields: [
      ["Policy Holder", "Northstar Industries Fleet Operations"],
      ["Coverage", "Comprehensive Commercial Liability (Sample)"],
      ["Tracking", "Subject to annual renewal"],
      ["Document Reference", "NS-INS-2026-DEMO"],
    ],
  },
  {
    slug: "vehicle-registration",
    title: "Vehicle Registration Smart Card (Demo)",
    category: "Compliance",
    summary: "Fictional vehicle registration record used to verify fleet onboarding checklists.",
    fields: [
      ["Registered Owner", "Northstar Industries"],
      ["Fleet Unit", "NS-FLEET-042 (Fictional)"],
      ["Tracking", "Subject to renewal verification"],
      ["Document Reference", "NS-REG-2026-DEMO"],
    ],
  },
  {
    slug: "employment-agreement",
    title: "Standard Employment Agreement",
    category: "Employment",
    summary: "Fictional employment contract outlining standard working hours and benefits.",
    fields: [
      ["Employer", "Northstar Industries"],
      ["Working Days", "Monday through Friday"],
      ["Leave Entitlement", "20 Annual / 10 Sick / 8 Casual Days"],
      ["Document Reference", "NS-EMP-2026-DEMO"],
    ],
  },
  {
    slug: "university-letter",
    title: "University Enrollment Verification Letter",
    category: "Academic",
    summary: "Fictional academic bonafide letter for Northstar Industries internship candidates.",
    fields: [
      ["Institution", "Demo Institute of Technology (Fictional)"],
      ["Program", "B.S. Computer Science"],
      ["Standing", "Good Academic Standing"],
      ["Document Reference", "NS-UNI-2026-DEMO"],
    ],
  },
  {
    slug: "internship-agreement",
    title: "Internship Program Agreement",
    category: "Employment",
    summary: "Fictional 12-week internship agreement for Northstar Industries engineering interns.",
    fields: [
      ["Host Organization", "Northstar Industries"],
      ["Duration", "12 Weeks"],
      ["Mentorship", "Assigned Engineering Mentor"],
      ["Document Reference", "NS-INT-2026-DEMO"],
    ],
  },
];

async function renderDemoPdf(spec: DemoTemplateSpec): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${spec.title} — DEMO`);
  pdfDoc.setAuthor("Northstar Industries (HireFlow Demo)");

  const page = pdfDoc.addPage([612, 792]);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Diagonal DEMO watermark
  page.drawText("DEMO DOCUMENT — FICTIONAL DATA", {
    x: 95,
    y: 260,
    size: 28,
    font: fontBold,
    color: rgb(0.9, 0.91, 0.94),
    rotate: degrees(35),
  });

  // Top header border & brand block
  page.drawRectangle({
    x: 48,
    y: 700,
    width: 516,
    height: 44,
    borderColor: rgb(0.89, 0.89, 0.91),
    borderWidth: 1,
    color: rgb(0.97, 0.97, 0.98),
  });

  page.drawText("HireFlow  |  Northstar Industries", {
    x: 64,
    y: 724,
    size: 11,
    font: fontBold,
    color: rgb(0.09, 0.09, 0.09),
  });

  page.drawText("FICTIONAL SAMPLE TEMPLATE — DO NOT USE REAL PERSONAL INFORMATION", {
    x: 64,
    y: 709,
    size: 8,
    font: fontRegular,
    color: rgb(0.44, 0.44, 0.48),
  });

  // Document Title & Category
  page.drawText(spec.title, {
    x: 48,
    y: 656,
    size: 18,
    font: fontBold,
    color: rgb(0.09, 0.09, 0.09),
  });

  page.drawText(`Category: ${spec.category}`, {
    x: 48,
    y: 636,
    size: 10,
    font: fontRegular,
    color: rgb(0.31, 0.27, 0.9),
  });

  page.drawText(spec.summary, {
    x: 48,
    y: 608,
    size: 10,
    font: fontRegular,
    color: rgb(0.25, 0.25, 0.28),
  });

  // Structured fields table
  let cursorY = 560;
  for (const [label, value] of spec.fields) {
    page.drawRectangle({
      x: 48,
      y: cursorY - 12,
      width: 516,
      height: 30,
      borderColor: rgb(0.89, 0.89, 0.91),
      borderWidth: 1,
    });

    page.drawText(label, {
      x: 60,
      y: cursorY,
      size: 9.5,
      font: fontBold,
      color: rgb(0.44, 0.44, 0.48),
    });

    page.drawText(value, {
      x: 230,
      y: cursorY,
      size: 10,
      font: fontRegular,
      color: rgb(0.09, 0.09, 0.09),
    });

    cursorY -= 36;
  }

  // Footer disclaimer
  page.drawLine({
    start: { x: 48, y: 80 },
    end: { x: 564, y: 80 },
    thickness: 1,
    color: rgb(0.89, 0.89, 0.91),
  });

  page.drawText(
    "Generated locally by HireFlow (scripts/generate-demo-pdfs.ts). All names and records are 100% fictional.",
    {
      x: 48,
      y: 62,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.44, 0.44, 0.48),
    }
  );

  return pdfDoc.save();
}

async function main(): Promise<void> {
  const outDir = path.join(process.cwd(), "supabase", "demo-templates");
  await mkdir(outDir, { recursive: true });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabase =
    supabaseUrl && serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  for (const spec of DEMO_TEMPLATES) {
    const bytes = await renderDemoPdf(spec);
    const localPath = path.join(outDir, `${spec.slug}.pdf`);
    await writeFile(localPath, bytes);

    if (supabase) {
      const storagePath = `demo-templates/${spec.slug}.pdf`;
      const { error } = await supabase.storage
        .from("employee-documents")
        .upload(storagePath, bytes, {
          contentType: "application/pdf",
          upsert: true,
        });

      if (error) {
        throw new Error(`Failed to upload ${storagePath}: ${error.message}`);
      }
      console.log(`Generated & uploaded ${storagePath} (${bytes.byteLength} bytes)`);
    } else {
      console.log(`Generated local ${localPath} (${bytes.byteLength} bytes)`);
    }
  }

  if (!supabase) {
    console.log(
      "Supabase env vars not set; skipped remote Storage upload. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to upload to employee-documents/demo-templates/."
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
