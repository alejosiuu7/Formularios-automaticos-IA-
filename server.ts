import express, { Request } from "express";
import { createServer as createViteServer } from "vite";
import multer from "multer";
import path from "path";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

// Extender el tipo Request para incluir Multer
interface MulterRequest extends Request {
  file?: Express.Multer.File;
}

const app = express();
const PORT = 3000;
const upload = multer({ storage: multer.memoryStorage() });

// Configuración de rutas de almacenamiento
const STORAGE_DIR = path.join(process.cwd(), "storage");
const TEMPLATES_DIR = path.join(STORAGE_DIR, "templates");
const MAPPINGS_DIR = path.join(STORAGE_DIR, "mappings");

// Asegurar que existan los directorios
[STORAGE_DIR, TEMPLATES_DIR, MAPPINGS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Inicializar Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

async function startServer() {
  try {
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    // Logging middleware for debugging
    app.use((req, res, next) => {
      console.log(`${req.method} ${req.url}`);
      next();
    });

    // Endpoint de Salud
    app.get("/api/health", (req, res) => {
      res.json({ status: "ok", model: "gemini-3-flash-preview" });
    });

    // Listar templates
    app.get("/api/templates", (req, res) => {
      try {
        if (!fs.existsSync(TEMPLATES_DIR)) {
          fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
        }
        const files = fs.readdirSync(TEMPLATES_DIR).filter(f => f.endsWith(".pdf"));
        res.json(files);
      } catch (err) {
        console.error("Error listing templates:", err);
        res.status(500).json({ error: "Error al listar templates" });
      }
    });

    // Endpoint Principal: Procesar PDF
    app.post("/api/process", upload.single("file"), async (req: MulterRequest, res) => {
    try {
      const { file } = req;
      const dataStr = req.body.data;
      
      if (!file || !dataStr) {
        return res.status(400).json({ error: "Faltan archivos o datos JSON" });
      }

      const userData = JSON.parse(dataStr);
      const base64File = file.buffer.toString("base64");

      // 1. Identificación Inteligente del Template
      const templates = fs.readdirSync(TEMPLATES_DIR).filter(f => f.endsWith(".pdf"));
      
      if (templates.length === 0) {
        return res.status(404).json({ error: "No hay templates maestros cargados en /storage/templates/" });
      }

      const idResponse = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            inlineData: {
              mimeType: file.mimetype,
              data: base64File
            }
          },
          {
            text: `Compara este documento con la siguiente lista de archivos maestros: ${templates.join(", ")}. 
            Identifica cuál coincide visualmente. 
            Responde ÚNICAMENTE en JSON con este formato: {"template": "nombre_archivo.pdf", "confidence": 0.95}. 
            Si no hay coincidencia clara (>0.8), devuelve null en template.`
          }
        ],
        config: {
          responseMimeType: "application/json"
        }
      });

      const idResult = JSON.parse(idResponse.text || "{}");
      
      if (!idResult.template || idResult.confidence < 0.8) {
        return res.status(404).json({ 
          error: "Formulario no reconocido", 
          confidence: idResult.confidence,
          details: "La IA no pudo asociar el documento con ningún template maestro con suficiente confianza."
        });
      }

      const templatePath = path.join(TEMPLATES_DIR, idResult.template);
      const mappingPath = path.join(MAPPINGS_DIR, `${idResult.template}.json`);

      let mapping;

      // 2. Obtener o Generar Coordenadas (Mapping)
      if (fs.existsSync(mappingPath)) {
        mapping = JSON.parse(fs.readFileSync(mappingPath, "utf-8"));
      } else {
        // Pedir a Gemini que analice el PDF maestro para encontrar campos
        const templateBuffer = fs.readFileSync(templatePath);
        const mapResponse = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: [
            {
              inlineData: {
                mimeType: "application/pdf",
                data: templateBuffer.toString("base64")
              }
            },
            {
              text: `Analiza este PDF maestro e identifica las coordenadas (x, y) de los campos vacíos o etiquetas que deben ser llenadas.
              Las coordenadas deben estar en puntos de PDF (72 DPI), con origen (0,0) en la esquina INFERIOR IZQUIERDA (estándar PDF).
              Devuelve un JSON con este formato: {"fields": [{"name": "nombre_del_campo", "x": 120, "y": 450}]}.
              Sé extremadamente preciso.`
            }
          ],
          config: {
            responseMimeType: "application/json"
          }
        });

        mapping = JSON.parse(mapResponse.text || "{}");
        fs.writeFileSync(mappingPath, JSON.stringify(mapping, null, 2));
      }

      // 3. Procesamiento Binario (Llenado del PDF)
      const existingPdfBytes = fs.readFileSync(templatePath);
      const pdfDoc = await PDFDocument.load(existingPdfBytes);
      const pages = pdfDoc.getPages();
      const firstPage = pages[0];
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Estampar datos
      mapping.fields.forEach((field: any) => {
        const value = userData[field.name];
        if (value) {
          firstPage.drawText(String(value), {
            x: field.x,
            y: field.y,
            size: 11,
            font: font,
            color: rgb(0, 0, 0),
          });
        }
      });

      const pdfBytes = await pdfDoc.save();

      // 4. Respuesta Binaria
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename=filled_${idResult.template}`);
      res.send(Buffer.from(pdfBytes));

    } catch (error: any) {
      console.error("Error en el procesamiento:", error);
      res.status(500).json({ error: "Error interno del servidor", details: error.message });
    }
  });

  // Endpoint para subir templates maestros
  app.post("/api/templates", upload.single("file"), (req: MulterRequest, res) => {
    if (!req.file) return res.status(400).send("No se subió ningún archivo");
    const targetPath = path.join(TEMPLATES_DIR, req.file.originalname);
    fs.writeFileSync(targetPath, req.file.buffer);
    res.json({ message: "Template guardado", filename: req.file.originalname });
  });

  // Middleware de Vite para desarrollo
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
  });
} catch (err) {
  console.error("Failed to start server:", err);
}
}

startServer();
