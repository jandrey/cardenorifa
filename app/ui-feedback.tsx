"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

export type ToastState = { message: string; tone?: "success" | "error" } | null;

type DialogOptions = {
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: "danger" | "warning";
};

export type ConfirmOptions = DialogOptions & (
  | { mode?: "confirm"; onConfirm: () => void }
  | { mode: "alert"; onConfirm?: never }
);

export type RequestConfirm = (options: ConfirmOptions) => void;

const flashKey = "caderno-rifas-flash";

export function setFlashToast(message: string) {
  sessionStorage.setItem(flashKey, message);
}

export function takeFlashToast() {
  const message = sessionStorage.getItem(flashKey);
  sessionStorage.removeItem(flashKey);
  return message;
}

export function ConfirmDialog({ confirmation, pending, onClose }: {
  confirmation: ConfirmOptions | null;
  pending: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const isAlert = confirmation?.mode === "alert";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (confirmation && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!confirmation && dialog.open) {
      dialog.close();
    }
  }, [confirmation]);

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}
    >
      <div className="confirm-dialog-card">
        <div className={`confirm-dialog-icon ${confirmation?.tone ?? "warning"}`}><CircleAlert /></div>
        <button className="confirm-dialog-close" aria-label="Fechar confirmação" onClick={onClose} disabled={pending}><X /></button>
        <span>{isAlert ? "Ação não realizada" : "Confirmação necessária"}</span>
        <h2 id={titleId}>{confirmation?.title}</h2>
        <p id={descriptionId}>{confirmation?.description}</p>
        <div className={`confirm-dialog-actions ${isAlert ? "alert" : ""}`}>
          {isAlert ? (
            <button ref={cancelRef} className="warning" onClick={onClose}>Entendi</button>
          ) : (
            <>
              <button ref={cancelRef} onClick={onClose} disabled={pending}>Cancelar</button>
              <button className={confirmation?.tone === "danger" ? "danger" : "warning"} disabled={pending} onClick={() => {
                const action = confirmation?.onConfirm;
                onClose();
                action?.();
              }}>{pending ? "Aguarde…" : confirmation?.confirmLabel ?? "Confirmar"}</button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function ActionToast({ toast }: { toast: ToastState }) {
  const tone = toast?.tone ?? "success";
  return (
    <div className={`toast ${toast ? "show" : ""} ${tone}`} role={tone === "error" ? "alert" : "status"} aria-live={tone === "error" ? "assertive" : "polite"}>
      {tone === "error" ? <CircleAlert /> : <CircleCheck />}
      <span>{toast?.message}</span>
    </div>
  );
}
