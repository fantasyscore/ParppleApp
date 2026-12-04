import React from "react";
import FaceVerifyDialog from "../../../../common/FaceVerifyDialog";
import { FaceVerificationStage } from "../../../../hooks/useFaceVerification";

interface ProfileVerifyModalProps {
  visible: boolean;
  stage: FaceVerificationStage;
  error: string;
  onStart: () => void;
  onClose: () => void;
}

const PROMPT = {
  title: "Verify Your Identity",
  message: "Complete a quick face verification to secure your account. This process takes only a few seconds.",
  startLabel: "Start",
};

/** "Verify your identity" dialog opened from the profile header's Verify button. */
const ProfileVerifyModal = (props: ProfileVerifyModalProps) => <FaceVerifyDialog {...props} prompt={PROMPT} />;

export default ProfileVerifyModal;
