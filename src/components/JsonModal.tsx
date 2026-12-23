import { useEffect, useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { validateAndSanitizeProject } from '../core/presets';
import type { PamphletProject } from '../core/types';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';

interface JsonModalProps {
  open: boolean;
  project: PamphletProject;
  onClose: () => void;
  onImportProject: (project: PamphletProject) => void;
}

export function JsonModal({
  open,
  project,
  onClose,
  onImportProject,
}: JsonModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [open]);

  useDialogFocusTrap({
    open,
    dialogRef,
    initialFocusRef: closeBtnRef,
    onClose,
  });

  if (!open) return null;

  const handleDownloadJson = () => {
    const exportProject: PamphletProject = project.title.trim()
      ? project
      : { ...project, title: 'UNTITLED ZINE' };
    const slug =
      exportProject.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'foldslab-project';
    const blob = new Blob([JSON.stringify(exportProject, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.foldslab.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    setErrorMsg(null);
    setSuccessMsg(`Downloaded ${slug}.foldslab.json`);
  };

  const handleFileText = (text: string) => {
    try {
      const parsed = JSON.parse(text);
      const res = validateAndSanitizeProject(parsed);
      if (!res.ok) {
        setSuccessMsg(null);
        setErrorMsg(`Invalid FoldSlab file: ${res.error}`);
        return;
      }
      onImportProject(res.project);
      setErrorMsg(null);
      setSuccessMsg(`Loaded "${res.project.title}" successfully.`);
      onClose();
    } catch {
      setSuccessMsg(null);
      setErrorMsg('Could not parse JSON file. Ensure it is valid .foldslab.json.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setSuccessMsg(null);
      setErrorMsg('Project JSON file exceeds 12 MB safety limit.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (!openRef.current) return;
      if (typeof reader.result === 'string') {
        handleFileText(reader.result);
      }
    };
    reader.onerror = () => {
      if (!openRef.current) return;
      setSuccessMsg(null);
      setErrorMsg('Could not read the selected file from disk.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="json-modal-title"
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg bg-white border-4 border-black brutal-shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#FFE600] border-b-4 border-black px-4 py-3 flex items-center justify-between">
          <h2 id="json-modal-title" className="text-sm font-bold">
            SAVE / LOAD .FOLDSLAB.JSON
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close JSON Save/Load Modal"
            className="brutal-btn bg-white text-black p-1"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 bg-[#FFF6B3] space-y-4">
          <div className="border-[3px] border-black bg-white p-3 brutal-shadow-sm">
            <h3 className="text-xs font-bold mb-1">EXPORT PROJECT FILE</h3>
            <p className="text-[11px] mb-3">
              Save your complete pamphlet (panels, tables, statblocks, style, and embedded local artwork) as a portable offline JSON archive.
            </p>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="brutal-btn bg-pink-focus bg-[#FF2E93] text-black px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              DOWNLOAD .FOLDSLAB.JSON
            </button>
          </div>

          <div className="border-[3px] border-black bg-white p-3 brutal-shadow-sm">
            <h3 className="text-xs font-bold mb-1">IMPORT PROJECT FILE</h3>
            <p className="text-[11px] mb-3">
              Load a previously exported <code>.foldslab.json</code> file. Schema, SVGs, and colors are validated automatically.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="brutal-btn bg-[#FFE600] text-black px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              CHOOSE .JSON FILE
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="border-[3px] border-black bg-[#FF2E93] text-black p-2.5 text-xs font-bold"
            >
              ERROR: {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="border-[3px] border-black bg-[#FFE600] text-black p-2.5 text-xs font-bold">
              {successMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
