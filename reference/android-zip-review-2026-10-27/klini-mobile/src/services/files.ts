import { shareClinicalRecordWith, shareMedicationWith } from './clinicalRecordShareWorkflow';
import { Platform, Share } from "react-native";
import { Asset } from "expo-asset";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { Appointment, Attachment, Doctor, ClinicalRecord, Medication } from "../domain/types";
import { localDateTime } from "../domain/dates";

const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
type ClinicalMode = 'camera' | 'photo' | 'pdf';
type PickedFile = Pick<DocumentPicker.DocumentPickerAsset, 'uri' | 'name' | 'size' | 'mimeType' | 'file'>;
class AttachmentError extends Error {}

// Only the original draft object can release its own copy. A stored URI is never a deletion target.
const clinicalDrafts = new WeakMap<Attachment, File>();

export function retainClinicalAttachment(attachment: Attachment): void {
  clinicalDrafts.delete(attachment);
}

export function discardClinicalAttachment(attachment: Attachment): void {
  const file = clinicalDrafts.get(attachment);
  if (!file) return;
  try {
    if (file.exists) file.delete();
    clinicalDrafts.delete(attachment);
  } catch { /* An inaccessible file must not block closing the draft. */ }
}

export async function savePhotoAttachment(uri: string): Promise<Attachment> {
  const capturedAt = Date.now();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    if (blob.size > MAX_ATTACHMENT_BYTES) throw new Error('La foto supera 2 MB. Repite la captura.');
    const mimeType = blob.type || 'image/jpeg';
    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const savedUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('No se pudo conservar la foto.'));
      reader.readAsDataURL(blob);
    });
    return { uri: savedUri, name: `Foto-${capturedAt}.${extension}`, mimeType };
  }
  const name = `Foto-${capturedAt}.jpg`;
  const source = new File(uri);
  if (source.size > MAX_ATTACHMENT_BYTES) throw new Error('La foto supera 2 MB. Repite la captura.');
  const dir = new Directory(Paths.document, 'attachments');
  dir.create({ idempotent: true, intermediates: true });
  const destination = new File(dir, name);
  await source.copy(destination);
  return { uri: destination.uri, name, mimeType: 'image/jpeg' };
}

export async function pickAttachment(mode: "file" | "photo" = "file"): Promise<Attachment | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // Android's picker cache can sit outside the Expo Go experience sandbox.
    // Keep the granted content URI and copy it into our own documents below.
    copyToCacheDirectory: Platform.OS !== "android",
    multiple: false,
    type: mode === "photo" ? "image/*" : ["application/pdf", "image/*", "text/plain"],
  });
  if (result.canceled) return null;
  return savePickedAttachment(result.assets[0]);
}

function checkSize(size?: number) {
  if (size !== undefined && size > MAX_ATTACHMENT_BYTES)
    throw new AttachmentError("Selecciona un archivo de hasta 2 MB.");
}

async function checkClinicalFile(source: Blob | File, mode: ClinicalMode) {
  if (!source.size) throw new AttachmentError('El archivo está vacío o no se puede leer.');
  if (mode !== 'pdf') return;
  // A browser or file provider can ignore the picker filter or omit the MIME type.
  let header: Uint8Array;
  if ('open' in source) {
    const handle = source.open(FileMode.ReadOnly);
    try { header = await handle.readBytes(5); } finally { handle.close(); }
  } else {
    header = new Uint8Array(await source.slice(0, 5).arrayBuffer());
  }
  if (String.fromCharCode(...header) !== '%PDF-') throw new AttachmentError('Selecciona un archivo PDF válido.');
}

async function savePickedAttachment(asset: PickedFile, clinical?: ClinicalMode): Promise<Attachment> {
  checkSize(asset.size);
  const mimeType = asset.mimeType || "application/octet-stream";
  if (Platform.OS === "web") {
    const blob = asset.file ?? await (await fetch(asset.uri)).blob();
    checkSize(blob.size);
    if (clinical) await checkClinicalFile(blob, clinical);
    const uri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reader.onabort = () => reject(new AttachmentError("No se pudo leer el archivo."));
      reader.readAsDataURL(clinical && blob.type !== mimeType ? blob.slice(0, blob.size, mimeType) : blob);
    });
    return { uri, name: asset.name, mimeType };
  }
  const source = new File(asset.uri);
  if (clinical && asset.uri.startsWith('file://')) checkSize(source.size);
  const dir = new Directory(Paths.document, "attachments");
  dir.create({ idempotent: true, intermediates: true });
  const safeName = asset.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const file = new File(
    dir,
    `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName}`,
  );
  if (file.exists) throw new AttachmentError('No se pudo crear la copia. Vuelve a intentarlo.');
  try {
    await source.copy(file);
    // Providers may omit the original size; validate the completed private copy.
    checkSize(file.size);
    if (clinical) await checkClinicalFile(file, clinical);
  } catch (error) {
    // Only remove the destination created for this attempt, never the original.
    try { if (file.exists) file.delete(); } catch { /* Preserve the copy error. */ }
    throw error;
  }
  const attachment = { uri: file.uri, name: asset.name, mimeType };
  if (clinical) clinicalDrafts.set(attachment, file);
  return attachment;
}

function releasePickerCopy(uri: string, mode: ClinicalMode) {
  try {
    if (Platform.OS === 'web') {
      if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
      return;
    }
    // Android PDFs use the provider URI. Only Expo's generated cache copies are disposable.
    if (mode === 'pdf' && Platform.OS === 'android') return;
    const folder = mode === 'pdf' ? 'DocumentPicker' : 'ImagePicker';
    const prefix = new Directory(Paths.cache, folder).uri.replace(/\/?$/, '/');
    if (!uri.startsWith(prefix) || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.[a-z0-9]+$/i.test(uri.slice(prefix.length))) return;
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch { /* The system also manages the picker cache. */ }
}

export async function sampleClinicalAttachment(): Promise<Attachment> {
  try {
    const asset = await Asset.fromModule(require('../../assets/clinical-sample.pdf')).downloadAsync();
    return await savePickedAttachment({
      uri: asset.localUri ?? asset.uri, name: 'Perfil de lípidos.pdf', mimeType: 'application/pdf',
    }, 'pdf');
  } catch {
    throw new AttachmentError('No se pudo cargar el PDF de ejemplo. Vuelve a intentarlo.');
  }
}

export async function pickClinicalAttachment(mode: ClinicalMode): Promise<Attachment | null> {
  let asset: PickedFile;
  if (mode === 'pdf') {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf', multiple: false, copyToCacheDirectory: Platform.OS !== 'android', base64: false,
    }).catch(() => { throw new AttachmentError('No se pudo abrir el selector de archivos. Vuelve a intentarlo.'); });
    if (result.canceled || !result.assets.length) return null;
    asset = { ...result.assets[0], mimeType: 'application/pdf' };
  } else {
    if (mode === 'camera' && Platform.OS !== 'web') {
      const permission = await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
      if (!permission?.granted) throw new AttachmentError('Permite el acceso a la cámara en los ajustes de Klini para tomar una foto.');
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'], allowsMultipleSelection: false, allowsEditing: false,
      quality: mode === 'camera' ? 0.7 : 1, base64: false, exif: false,
    };
    const result = await (mode === 'camera'
      ? ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.back })
      : ImagePicker.launchImageLibraryAsync(options)
    ).catch(() => { throw new AttachmentError(mode === 'camera'
      ? 'No se pudo abrir la cámara. Revisa los permisos o elige una foto.'
      : 'No se pudieron abrir tus fotos. Revisa los permisos y vuelve a intentarlo.'); });
    if (result.canceled || !result.assets.length) return null;
    const photo = result.assets[0];
    const mimeType = (photo.mimeType || photo.file?.type || 'image/jpeg').toLowerCase();
    const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1];
    asset = {
      uri: photo.uri, file: photo.file, mimeType,
      name: mode === 'photo' && photo.fileName ? photo.fileName : `Foto-${Date.now()}.${extension}`,
      // Android can return the uncompressed camera file size. Check the actual output below.
      size: mode === 'camera' ? undefined : photo.fileSize,
    };
  }
  try {
    if (!(Platform.OS === 'web' ? /^(blob:|data:)/i : /^(file|content):\/\//i).test(asset.uri))
      throw new AttachmentError('Selecciona un archivo local del dispositivo.');
    if (mode !== 'pdf' && !/^image\/(jpeg|png|webp|heic|heif|gif|avif|bmp)$/.test(asset.mimeType || ''))
      throw new AttachmentError('Selecciona una imagen compatible, como JPG o PNG.');
    return await savePickedAttachment(asset, mode);
  } catch (error) {
    if (error instanceof AttachmentError) throw error;
    throw new AttachmentError('No se pudo guardar el archivo. Revisa el espacio disponible y vuelve a intentarlo.');
  } finally {
    releasePickerCopy(asset.uri, mode);
  }
}

export async function openAttachment(a: Attachment): Promise<void> {
  if (Platform.OS === "web") {
    // A blob URL can display PDFs/images without navigating away from the app.
    const blob = await (await fetch(a.uri)).blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = a.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }
  if (!new File(a.uri).exists)
    throw new Error(
      "El archivo ya no está en este dispositivo. Vuelve a adjuntarlo.",
    );
  if (!(await Sharing.isAvailableAsync()))
    throw new Error(
      "No hay una aplicación disponible para compartir archivos.",
    );
  await Sharing.shareAsync(a.uri, {
    mimeType: a.mimeType,
    dialogTitle: `Abrir o compartir ${a.name}`,
  });
}
export async function exportText(
  filename: string,
  text: string,
  mimeType = "text/plain",
): Promise<void> {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }
  const file = new File(Paths.cache, filename.replace(/[^a-zA-Z0-9._-]/g, "_"));
  file.create({ overwrite: true });
  file.write(text);
  if (!(await Sharing.isAvailableAsync()))
    throw new Error(
      "No está disponible la opción de compartir en este dispositivo.",
    );
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle: filename,
    UTI: mimeType === "text/calendar" ? "com.apple.ical.ics" : "public.text",
  });
}
/** Clinical records use the system sheet directly, like body-parameter exports. */
export async function shareClinicalRecord(record: ClinicalRecord, patientName: string): Promise<void> {
  return shareClinicalRecordWith(record, patientName, {
    text: (filename, content) => exportText(filename, content),
    attachment: async (attachment, content, title) => {
      // Never fetch remote URLs or silently send a summary when the selected original is missing.
      if (!/^(file:|content:|data:|blob:)/i.test(attachment.uri)) throw new Error('El adjunto no es un archivo local. Vuelve a adjuntarlo antes de compartir.');
      if (Platform.OS === 'ios') {
        if (!attachment.uri.startsWith('file:') || !new File(attachment.uri).exists) throw new Error('El archivo ya no está en este iPhone. Vuelve a adjuntarlo.');
        // RN presents UIActivityViewController with text + the unchanged original file.
        // Dismissing resolves normally; opening the sheet never means the item was sent.
        await Share.share({ title, message: content, url: attachment.uri }, { subject: title });
      } else {
        await openAttachment(attachment);
      }
    },
  });
}

export async function shareMedication(medication: Medication, patientName: string): Promise<void> {
  return shareMedicationWith(medication, patientName, (filename, content) => exportText(filename, content));
}

function escapeICS(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}
function stamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}
export function calendarContent(
  appointment: Appointment,
  doctor: Doctor,
): string {
  const start = localDateTime(appointment.date, appointment.time);
  const end = new Date(start.getTime() + 30 * 60000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Klini//Agenda local//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${appointment.id}@klini.local`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeICS("Consulta · " + doctor.name)}`,
    `LOCATION:${escapeICS(appointment.mode === "Teleconsulta" ? "Teleconsulta" : doctor.address)}`,
    `DESCRIPTION:${escapeICS("Cita registrada localmente en Klini. Confirma la reserva con tu consultorio.")}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
export async function exportCalendar(
  appointment: Appointment,
  doctor: Doctor,
): Promise<void> {
  return exportText(
    `Klini-cita-${appointment.date}.ics`,
    calendarContent(appointment, doctor),
    "text/calendar",
  );
}
