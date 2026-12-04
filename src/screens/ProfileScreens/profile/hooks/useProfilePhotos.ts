import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { deletePhotoAPI, editProfile, getProfile } from "../../../../actions/authActions";
import { toastAlert } from "../../../../actions/UploadImageActions";
import { useLatest } from "../../../../hooks/useLatest";
import { usePhotoEditorUpload, UploadedPhoto } from "../../../../components/PhotoEditor/usePhotoEditorUpload";
import { useMinPhotos } from "../../../../appConfig/appConfig";

const MAX_PHOTOS = 4;

export interface ProfilePhoto {
  id: string;
  image: string;
  imageId: string;
  loading: boolean;
  /** Uploaded but not saved to the profile yet: the gallery is still below the minimum (see onUploaded) */
  pending?: boolean;
}

/**
 * The photos on the signed-in profile: mirrors `userData.gallery` locally so uploads and
 * deletions show immediately, and keeps the backend gallery (order + priority) in sync.
 */
export function useProfilePhotos(gallery: any[] | undefined, gender?: string) {
  const dispatch = useDispatch();
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const photosRef = useLatest(photos);
  // Set by the admin per gender (app config; 0 = no minimum). Never more than the profile can hold.
  const minPhotos = Math.min(useMinPhotos(gender), MAX_PHOTOS);

  useEffect(() => {
    if (gallery) {
      // Photos waiting to be saved (gallery below the minimum) stay in front of the saved ones
      setPhotos((prev) => [
        ...prev.filter((photo) => photo.pending),
        ...gallery.map((photo: any, index: number) => ({
          id: String(index),
          image: photo.url || "",
          imageId: photo._id || photo.id || "",
          loading: false,
        })),
      ].slice(0, MAX_PHOTOS));
    }
  }, [gallery]);

  const saveGallery = async (nextPhotos: ProfilePhoto[]) => {
    const galleryData = nextPhotos
      .filter((photo) => photo.image !== "")
      .map((photo, index) => ({ priority: index === 0, url: photo.image }));
    await dispatch(editProfile({ gallery: galleryData }, true) as any);
    dispatch(getProfile(false, true));
  };

  /**
   * The server refuses to save a gallery with fewer photos than the admin's minimum, even one that grows (1 → 2 of
   * 3). So below the minimum new photos are only kept on screen, and the whole gallery is saved once it reaches it.
   */
  const saveOrHold = async (nextPhotos: ProfilePhoto[]) => {
    const count = nextPhotos.filter((photo) => photo.image).length;
    if (minPhotos > 0 && count < minPhotos) {
      const missing = minPhotos - count;
      toastAlert.showToastError(
        `Add ${missing} more photo${missing > 1 ? "s" : ""} to save. Your profile needs at least ${minPhotos} photos`
      );
      return;
    }
    setPhotos(nextPhotos.map((photo) => (photo.pending ? { ...photo, pending: false } : photo)));
    await saveGallery(nextPhotos);
  };

  const { pickAndEdit, editorVisible, editorProps } = usePhotoEditorUpload({
    canStart: () => {
      if (photosRef.current.some((photo) => photo.loading)) {
        toastAlert.showToastError("Please wait for the current action to finish.");
        return false;
      }
      return true;
    },
    onUploaded: async (_context: any, uploaded: UploadedPhoto) => {
      // The new photo becomes the main one
      const combined = [
        { id: `new-${Date.now()}`, image: uploaded.url, imageId: uploaded.imageId, loading: false, pending: true },
        ...photosRef.current.filter((photo) => !photo.loading),
      ].slice(0, MAX_PHOTOS);
      setPhotos(combined);
      await saveOrHold(combined);
    },
  });

  const setLoading = (id: string, loading: boolean) =>
    setPhotos((prev) => prev.map((photo) => (photo.id === id ? { ...photo, loading } : photo)));

  const deletePhoto = async (photo: ProfilePhoto) => {
    if (photo.loading) return;

    // Not on the profile yet: just drop it (nothing to delete on the server)
    if (photo.pending) {
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      return;
    }

    const validCount = photosRef.current.filter((p) => p.image).length;
    if (minPhotos > 0 && validCount <= minPhotos && photo.image) {
      toastAlert.showToastError(
        `Your profile needs at least ${minPhotos} photo${minPhotos > 1 ? "s" : ""}. Add another photo before deleting this one`
      );
      return;
    }

    // Never reached the backend: just drop it locally
    if (!photo.imageId) {
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      return;
    }

    setLoading(photo.id, true);
    try {
      const res = await dispatch(deletePhotoAPI({ imageId: photo.imageId }) as any);
      if (res?.statusCode === 200 || res?.success || res?.code === 200) {
        // Waiting photos are saved along with the rest, so they are no longer pending
        const remaining = photosRef.current
          .filter((p) => p.id !== photo.id)
          .map((p) => (p.pending ? { ...p, pending: false } : p));
        setPhotos(remaining);
        await saveGallery(remaining);
      } else {
        setLoading(photo.id, false);
        toastAlert.showToastError(res?.message || "Failed to delete image");
      }
    } catch (err: any) {
      console.error("[ProfilePhotos] Delete API error:", err);
      setLoading(photo.id, false);
      toastAlert.showToastError(err?.message || "An error occurred while deleting the image");
    }
  };

  return {
    photos,
    canAddMore: photos.length < MAX_PHOTOS,
    pickAndEdit,
    deletePhoto,
    editorVisible,
    editorProps,
  };
}
