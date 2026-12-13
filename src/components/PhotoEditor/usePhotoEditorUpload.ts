import { useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import { useDispatch, useSelector } from "react-redux";
import { uploadImagesPhotoAPI } from "../../actions/authActions";
import { appOperation } from "../../appOperation";
import { PhotoEditorResult } from "./PhotoEditorModal";

export interface UploadedPhoto {
  url: string;
  imageId: string;
  /** `data.asset_id` from asset/upload (the photo-warning replace API needs it) */
  assetId: string;
}

interface EditorSession {
  visible: boolean;
  /** Opaque caller value passed to pickAndEdit, handed back on success */
  context: any;
  imageUri: string;
  fileName: string;
}

const CLOSED_SESSION: EditorSession = {
  visible: false,
  context: null,
  imageUri: "",
  fileName: "",
};

type LocalFile = { uri: string; name: string; type: string };

/** The image part of the form */
const imagePart = (file: LocalFile) => ({ uri: file.uri, type: file.type, name: file.name } as any);

type UploadOutcome = {
  ok: boolean;
  uploaded?: UploadedPhoto;
  message?: string;
  /** The photo failed the checks (nudity, no face, gender): retrying the same photo won't help */
  rejected?: boolean;
  /** Too many checks / uploads (HTTP 429, 20 per 15 minutes): retrying now won't help either */
  limited?: boolean;
};

/** Verify and upload each allow 20 requests per 15 minutes; over that the server answers 429 */
const RATE_LIMIT_STATUS = 429;

/** "Too many..." (429): only OK, since Retry would hit the same limit */
const showRateLimit = (message?: string) =>
  new Promise<void>((resolve) => {
    Alert.alert(
      "Please Wait a Bit",
      message || "Too many tries. Please try again later.",
      [{ text: "OK", onPress: () => resolve() }],
      { cancelable: false }
    );
  });

interface Options {
  /** Return false (optionally after showing a toast) to block picking */
  canStart?: () => boolean;
  /**
   * Gender sent with the upload (the backend picks a moderation model from it). Defaults to the
   * signed-in user's; onboarding passes the one being entered, since there is no profile yet.
   */
  getGender?: () => string | undefined;
  /**
   * Called once the backend has stored the photo, right before the editor
   * closes. Awaited, so follow-up API calls keep the busy overlay up.
   */
  onUploaded: (context: any, uploaded: UploadedPhoto) => void | Promise<void>;
}

/**
 * The shared pick → crop (3:4) → face-detect → edit → upload pipeline behind
 * every profile photo entry point. Screens call pickAndEdit(context) from their Upload tile
 * and spread `editorProps` onto a PhotoEditorModal; everything else — gallery
 * permission, single-photo picker, the Done flatten upload, the Skip upload,
 * and Retry/Cancel error handling — lives here so
 * the flow stays identical on every screen.
 */
export function usePhotoEditorUpload({ canStart, getGender, onUploaded }: Options) {
  const dispatch = useDispatch();
  const userData = useSelector((state: any) => state.auth.userData);

  const [session, setSession] = useState<EditorSession>(CLOSED_SESSION);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("Uploading...");
  const isPickerOpenRef = useRef(false);
  // The crop step's photo passed asset/verify: only then may this photo be uploaded (upload runs no checks)
  const verifiedRef = useRef(false);
  // Set at once (state only changes on the next render): a second tap on Next / Done / Skip is ignored, so it can't
  // verify again or upload the same photo twice
  const workingRef = useRef(false);
  // True once this photo has been uploaded: nothing else (verify or upload) runs for it until a new photo is picked
  const finishedRef = useRef(false);
  // session is read inside async editor callbacks; a ref avoids stale closures
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const pickAndEdit = async (context?: any) => {
    if (isPickerOpenRef.current || sessionRef.current.visible) {
      console.log("[PhotoEditorUpload] Picker or editor already open. Request ignored.");
      return;
    }
    if (canStart && !canStart()) return;

    try {
      // No storage permission is needed: the system photo picker returns the chosen photo on its own

      isPickerOpenRef.current = true;

      launchImageLibrary(
        {
          mediaType: "photo",
          selectionLimit: 1,
          // Full quality: the editor needs the original pixels, and the only
          // file ever uploaded is the editor's bounded output
          quality: 1,
          ...(Platform.OS === "ios" && { presentationStyle: "pageSheet" as const }),
        },
        async (res: any) => {
          isPickerOpenRef.current = false;

          if (res.didCancel) return;
          if (res.errorCode || res.errorMessage) {
            console.error("[PhotoEditorUpload] Picker error:", res.errorMessage || res.errorCode);
            return;
          }
          const asset = res.assets?.[0];
          if (!asset?.uri) return;

          // The editor crops to 3:4 first, then runs face detection on the cropped photo
          verifiedRef.current = false;
          finishedRef.current = false;
          setSession({
            visible: true,
            context,
            imageUri: asset.uri,
            fileName: asset.fileName || `image_${Date.now()}.jpg`,
          });
        }
      );
    } catch (e) {
      console.error("[PhotoEditorUpload] pickAndEdit exception:", e);
      isPickerOpenRef.current = false;
    }
  };

  /** Step 1, POST asset/verify: runs the photo checks on the photo without mask; passed, or the reason it failed */
  const verifyFile = async (
    file: LocalFile,
    reason: "crop" | "not-checked"
  ): Promise<{ passed?: boolean; message?: string; rejected?: boolean; limited?: boolean }> => {
    if (finishedRef.current) {
      console.log(`[PhotoEditorUpload] Verify skipped (${reason}): this photo is already uploaded`);
      return { message: "This photo is already uploaded." };
    }
    console.log(`[PhotoEditorUpload] Verify (${reason})`);
    try {
      const formData = new FormData();
      formData.append("image", imagePart(file));
      formData.append("gender", (getGender ? getGender() : userData?.gender) ?? "");
      const response: any = await appOperation.customer.verifyPhotoAPI(formData);
      // A failed check comes back as 200 with data.success false
      if (response?.statusCode == 200 && response?.data?.success === true) {
        verifiedRef.current = true;
        return { passed: true };
      }
      return {
        rejected: response?.data?.success === false,
        message: response?.data?.message || response?.message || "We couldn't check this photo. Please try again.",
      };
    } catch (err: any) {
      console.error("[PhotoEditorUpload] Verify failed:", err);
      if (err?.code === RATE_LIMIT_STATUS) {
        return { limited: true, message: err?.message || "Too many photo checks. Please try again later" };
      }
      return { message: err?.message || "We couldn't check this photo. Please try again." };
    }
  };

  /** Step 2, POST asset/v2/upload: stores the photo (mask / emoji included); no checks run here */
  const sendUpload = async (file: LocalFile): Promise<UploadOutcome> => {
    try {
      const formData = new FormData();
      formData.append("image", imagePart(file));
      const response: any = await dispatch(uploadImagesPhotoAPI(formData));
      console.log("[PhotoEditorUpload] Upload response:", response);

      if (response?.statusCode === 200 && response?.data && response?.data?.success !== false) {
        const url =
          typeof response.data === "string"
            ? response.data
            : response.data.url || response.data.image || response.data.fileUrl || "";
        const imageId = response.data?._id || response.data?.id || "";
        const assetId = response.data?.asset_id ? String(response.data.asset_id) : "";
        if (url) return { ok: true, uploaded: { url, imageId, assetId } };
      }
      return {
        ok: false,
        message: response?.data?.message || response?.message || "Unsupported image format or size.",
      };
    } catch (err: any) {
      console.error("[PhotoEditorUpload] Upload failed:", err);
      if (err?.code === RATE_LIMIT_STATUS) {
        return { ok: false, limited: true, message: err?.message || "Too many uploads. Please try again later" };
      }
      return { ok: false, message: err?.message || "An error occurred during upload. Please try again." };
    }
  };

  /**
   * Uploads the final photo, only once the crop step's photo has passed verify (it's checked before the mask goes on,
   * since a mask can hide the face). Without that (no crop step ran), this photo is checked first.
   */
  const uploadFile = async (file: LocalFile): Promise<UploadOutcome> => {
    if (!verifiedRef.current) {
      setBusyLabel("Checking photo...");
      const verified = await verifyFile(file, "not-checked");
      if (!verified.passed) {
        return { ok: false, message: verified.message, rejected: verified.rejected, limited: verified.limited };
      }
    }
    setBusyLabel("Uploading...");
    const outcome = await sendUpload(file);
    // Done with this photo: nothing more runs for it until a new photo is picked
    if (outcome.ok) {
      verifiedRef.current = false;
      finishedRef.current = true;
    }
    return outcome;
  };

  /**
   * Crop step's Next: checks the cropped photo before the mask step. Not accepted -> "Photo Not Accepted" and the editor
   * stays on the crop step. Network / server error -> Retry or Cancel.
   */
  const onEditorCropped = async (result: PhotoEditorResult): Promise<boolean> => {
    if (workingRef.current || finishedRef.current) return false;
    workingRef.current = true;
    const file: LocalFile = {
      uri: result.uri,
      name: sessionRef.current.fileName.replace(/\.[^.]+$/, "") + ".jpg",
      type: "image/jpeg",
    };
    verifiedRef.current = false;
    setBusyLabel("Checking photo...");
    setBusy(true);
    try {
      while (true) {
        const verified = await verifyFile(file, "crop");
        if (verified.passed) return true;
        if (verified.limited) {
          await showRateLimit(verified.message);
          return false;
        }
        if (verified.rejected) {
          await new Promise<void>((resolve) => {
            Alert.alert(
              "Photo Not Accepted",
              verified.message || "This photo can't be used. Please choose another one.",
              [{ text: "OK", onPress: () => resolve() }],
              { cancelable: false }
            );
          });
          return false;
        }
        const choice = await new Promise<"retry" | "cancel">((resolve) => {
          Alert.alert(
            "Couldn't Check Photo",
            verified.message || "Something went wrong while checking this photo.",
            [
              { text: "Cancel", style: "cancel", onPress: () => resolve("cancel") },
              { text: "Retry", onPress: () => resolve("retry") },
            ],
            { cancelable: false }
          );
        });
        if (choice === "cancel") return false;
      }
    } finally {
      workingRef.current = false;
      setBusy(false);
    }
  };

  /**
   * Shared tail of the editor flow: upload while the editor stays open behind
   * a busy overlay; close it only after the backend has the URL and the
   * caller's onUploaded finished. Failures offer Retry (same file) or Cancel
   * (nothing saved, editor stays open so the user's edits aren't lost).
   */
  const uploadFromEditor = async (file: LocalFile) => {
    if (workingRef.current || finishedRef.current) {
      console.log("[PhotoEditorUpload] Upload ignored: already running or this photo is already uploaded");
      return;
    }
    workingRef.current = true;
    const { context } = sessionRef.current;
    setBusy(true);
    let done = false;
    while (!done) {
      const outcome = await uploadFile(file);
      if (outcome.ok && outcome.uploaded) {
        try {
          await onUploaded(context, outcome.uploaded);
        } catch (err) {
          console.error("[PhotoEditorUpload] onUploaded callback failed:", err);
        }
        done = true;
        setBusy(false);
        setSession(CLOSED_SESSION);
      } else if (outcome.limited) {
        // Over the 20-per-15-minutes limit: the editor stays open, the user can try again later
        await showRateLimit(outcome.message);
        done = true;
        setBusy(false);
      } else if (outcome.rejected) {
        // The photo itself isn't allowed: only "OK", so the user picks or edits another one (the editor stays open)
        await new Promise<void>((resolve) => {
          Alert.alert(
            "Photo Not Accepted",
            outcome.message || "This photo can't be used. Please choose another one.",
            [{ text: "OK", onPress: () => resolve() }],
            { cancelable: false }
          );
        });
        done = true;
        setBusy(false);
      } else {
        const choice = await new Promise<"retry" | "cancel">((resolve) => {
          Alert.alert(
            "Upload Failed",
            outcome.message || "Something went wrong while uploading this photo.",
            [
              { text: "Cancel", style: "cancel", onPress: () => resolve("cancel") },
              { text: "Retry", onPress: () => resolve("retry") },
            ],
            { cancelable: false }
          );
        });
        if (choice === "cancel") {
          done = true;
          setBusy(false);
        }
      }
    }
    workingRef.current = false;
  };

  /** Done: upload the flattened editor output (always a JPEG). */
  const onEditorDone = (result: PhotoEditorResult) =>
    uploadFromEditor({
      uri: result.uri,
      name: sessionRef.current.fileName.replace(/\.[^.]+$/, "") + "_edited.jpg",
      type: "image/jpeg",
    });

  /**
   * Skip: upload the cropped 3:4 photo without stickers. The editor already
   * flattened it to a bounded JPEG (long edge <= 2160), so unlike the raw
   * gallery file it can't trip the server's 413 Payload Too Large limit.
   */
  const onEditorSkip = (result: PhotoEditorResult) =>
    uploadFromEditor({
      uri: result.uri,
      name: sessionRef.current.fileName.replace(/\.[^.]+$/, "") + ".jpg",
      type: "image/jpeg",
    });

  const onEditorCancel = () => {
    if (busy) return;
    setSession(CLOSED_SESSION);
  };

  return {
    /** Launch the picker → editor → upload flow. context is echoed to onUploaded. */
    pickAndEdit,
    /** True while the editor modal should be mounted */
    editorVisible: session.visible,
    /** Spread onto <PhotoEditorModal /> */
    editorProps: {
      visible: session.visible,
      imageUri: session.imageUri,
      busy,
      busyLabel,
      onCancel: onEditorCancel,
      onDone: onEditorDone,
      onSkip: onEditorSkip,
      onCropped: onEditorCropped,
    },
  };
}
