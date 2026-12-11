import { useEffect, useState } from 'react';
import { FileCheck2, Upload } from 'lucide-react';

interface FileUploadPreviewProps {
  label: string;
  accept?: string;
  value?: File | null;
  existingUrl?: string | null;
  error?: string;
  onChange: (file: File | null) => void;
}

export function FileUploadPreview({
  label,
  accept = 'image/*,application/pdf',
  value,
  existingUrl,
  error,
  onChange,
}: FileUploadPreviewProps): JSX.Element {
  const [previewUrl, setPreviewUrl] = useState<string | null>(existingUrl ?? null);

  useEffect(() => {
    if (!value) {
      setPreviewUrl(existingUrl ?? null);
      return;
    }
    if (value.type.startsWith('image/')) {
      const objectUrl = URL.createObjectURL(value);
      setPreviewUrl(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }
    setPreviewUrl(null);
    return undefined;
  }, [value, existingUrl]);

  return (
    <div className="w-full">
      <span className="block text-sm font-medium text-slate-700 mb-1">{label}</span>
      <label
        className={`flex flex-col items-center justify-center gap-2 p-4 border-2 border-dashed rounded-md cursor-pointer transition-colors bg-slate-50 hover:bg-slate-100 ${
          error ? 'border-red-500' : 'border-slate-300'
        }`}
      >
        <input
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={label}
            className="h-24 w-24 object-cover rounded border border-slate-200"
          />
        ) : value ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700">
            <FileCheck2 className="w-5 h-5" strokeWidth={1.75} />
            <span className="truncate max-w-[220px]">{value.name}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Upload className="w-5 h-5" strokeWidth={1.75} />
            <span>Carregar ficheiro (Imagem ou PDF)</span>
          </div>
        )}
      </label>
      {error ? <p className="text-xs text-red-600 mt-1">{error}</p> : null}
    </div>
  );
}
