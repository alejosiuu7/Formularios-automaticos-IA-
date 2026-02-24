import React, { useState, useEffect } from "react";
import { 
  FileText, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Plus, 
  Database,
  Download,
  Eye
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState('{\n  "Nombre": "Juan Pérez",\n  "Email": "juan@example.com",\n  "Empresa": "Tech Solutions"\n}');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info', message: string } | null>(null);
  const [templates, setTemplates] = useState<string[]>([]);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    try {
      const res = await fetch("/api/templates");
      if (!res.ok) {
        const text = await res.text();
        console.error("Server error response:", text);
        throw new Error(`Error del servidor: ${res.status}`);
      }
      const data = await res.json();
      setTemplates(data);
    } catch (err) {
      console.error("Error fetching templates", err);
    }
  };

  const handleProcess = async () => {
    if (!file) {
      setStatus({ type: 'error', message: 'Por favor selecciona un archivo PDF o imagen.' });
      return;
    }

    setLoading(true);
    setStatus({ type: 'info', message: 'Gemini está identificando el formulario y extrayendo coordenadas...' });

    const formData = new FormData();
    formData.append("file", file);
    formData.append("data", data);

    try {
      const response = await fetch("/api/process", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Error procesando el archivo');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `resultado_${file.name}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setStatus({ type: 'success', message: '¡Formulario procesado y descargado con éxito!' });
    } catch (err: any) {
      setStatus({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleTemplateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const tFile = e.target.files?.[0];
    if (!tFile) return;

    setUploadingTemplate(true);
    const formData = new FormData();
    formData.append("file", tFile);

    try {
      await fetch("/api/templates", { method: "POST", body: formData });
      fetchTemplates();
      setStatus({ type: 'success', message: `Template "${tFile.name}" cargado correctamente.` });
    } catch (err) {
      setStatus({ type: 'error', message: 'Error al cargar el template.' });
    } finally {
      setUploadingTemplate(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#141414] font-sans p-6 md:p-12">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <header className="mb-12 border-b border-[#141414]/10 pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <h1 className="text-5xl font-serif italic tracking-tight mb-2">Gemini PDF Filler</h1>
            <p className="text-[#141414]/60 uppercase text-[11px] font-semibold tracking-widest">
              Microservicio de Visión Artificial & Llenado Inteligente
            </p>
          </div>
          <div className="flex items-center gap-4">
            <label className="cursor-pointer bg-[#141414] text-[#E4E3E0] px-6 py-3 rounded-full text-sm font-medium hover:bg-[#141414]/90 transition-all flex items-center gap-2">
              {uploadingTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Subir Master PDF
              <input type="file" className="hidden" accept=".pdf" onChange={handleTemplateUpload} />
            </label>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Sidebar: Templates */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-[#141414]/5">
              <h2 className="text-xs uppercase font-bold tracking-widest text-[#141414]/40 mb-4 flex items-center gap-2">
                <Database className="w-3 h-3" /> Templates Maestros
              </h2>
              <div className="space-y-2">
                {templates.length === 0 ? (
                  <p className="text-sm text-[#141414]/40 italic">No hay templates cargados.</p>
                ) : (
                  templates.map(t => (
                    <div key={t} className="flex items-center justify-between p-3 bg-[#F5F5F0] rounded-xl text-sm group">
                      <span className="truncate font-medium">{t}</span>
                      <Eye className="w-4 h-4 text-[#141414]/20 group-hover:text-[#141414] cursor-pointer transition-colors" />
                    </div>
                  ))
                )}
              </div>
            </div>

            {status && (
              <div className={cn(
                "p-4 rounded-2xl flex gap-3 items-start animate-in fade-in slide-in-from-top-2 duration-300",
                status.type === 'success' ? "bg-emerald-50 text-emerald-700 border border-emerald-100" :
                status.type === 'error' ? "bg-red-50 text-red-700 border border-red-100" :
                "bg-blue-50 text-blue-700 border border-blue-100"
              )}>
                {status.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> :
                 status.type === 'error' ? <AlertCircle className="w-5 h-5 shrink-0" /> :
                 <Loader2 className="w-5 h-5 shrink-0 animate-spin" />}
                <p className="text-sm font-medium leading-tight">{status.message}</p>
              </div>
            )}
          </div>

          {/* Main Content: Process */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white p-8 rounded-[32px] shadow-sm border border-[#141414]/5 space-y-8">
              {/* File Upload */}
              <div 
                className={cn(
                  "border-2 border-dashed rounded-3xl p-12 flex flex-col items-center justify-center transition-all cursor-pointer",
                  file ? "border-emerald-200 bg-emerald-50/30" : "border-[#141414]/10 hover:border-[#141414]/30 bg-[#F5F5F0]/50"
                )}
                onClick={() => document.getElementById('file-input')?.click()}
              >
                <input 
                  id="file-input"
                  type="file" 
                  className="hidden" 
                  accept=".pdf,image/*" 
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                {file ? (
                  <>
                    <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
                      <FileText className="w-8 h-8 text-emerald-600" />
                    </div>
                    <p className="font-bold text-lg">{file.name}</p>
                    <p className="text-sm text-emerald-600/60">Archivo seleccionado</p>
                  </>
                ) : (
                  <>
                    <div className="w-16 h-16 bg-[#141414]/5 rounded-full flex items-center justify-center mb-4">
                      <Upload className="w-8 h-8 text-[#141414]/40" />
                    </div>
                    <p className="font-bold text-lg">Sube el PDF a llenar</p>
                    <p className="text-sm text-[#141414]/40">O arrastra el archivo aquí</p>
                  </>
                )}
              </div>

              {/* JSON Data */}
              <div className="space-y-4">
                <h3 className="text-xs uppercase font-bold tracking-widest text-[#141414]/40 flex items-center gap-2">
                  <FileText className="w-3 h-3" /> Datos a Inyectar (JSON)
                </h3>
                <textarea 
                  className="w-full h-48 bg-[#141414] text-[#E4E3E0] p-6 rounded-3xl font-mono text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  spellCheck={false}
                />
              </div>

              {/* Action Button */}
              <button 
                onClick={handleProcess}
                disabled={loading || !file}
                className={cn(
                  "w-full py-5 rounded-full text-lg font-bold transition-all flex items-center justify-center gap-3",
                  loading || !file 
                    ? "bg-[#141414]/10 text-[#141414]/20 cursor-not-allowed" 
                    : "bg-[#141414] text-[#E4E3E0] hover:scale-[1.02] active:scale-[0.98]"
                )}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    Procesando con Gemini...
                  </>
                ) : (
                  <>
                    <Download className="w-6 h-6" />
                    Generar PDF Lleno
                  </>
                )}
              </button>
            </div>

            {/* Micro-labels */}
            <div className="flex justify-between items-center px-4">
              <div className="flex items-center gap-4">
                <span className="text-[10px] uppercase font-bold tracking-tighter text-[#141414]/30">Status: Online</span>
                <span className="text-[10px] uppercase font-bold tracking-tighter text-[#141414]/30">Model: Gemini 3 Flash</span>
              </div>
              <span className="text-[10px] uppercase font-bold tracking-tighter text-[#141414]/30">v1.0.0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
