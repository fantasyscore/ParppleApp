import React from "react";
import FaceVerifyDialog from "../../../../common/FaceVerifyDialog";
import { FaceVerificationStage } from "../../../../hooks/useFaceVerification";

interface LikeLimitModalProps {
  visible: boolean;
  stage: FaceVerificationStage;
  error: string;
  onStart: () => void;
  onClose: () => void;
}

const PROMPT = {
  title: "Like Limit Reached",
  message:
    "Your free likes for today are used up. Keep the likes flowing - get unlimited likes when you verify your profile. Your verification selfie is completely private and never shown to anyone.",
  startLabel: "Continue",
};

/** "Like limit reached": offers face verification for unlimited likes and shows the verification result. */
const LikeLimitModal = (props: LikeLimitModalProps) => <FaceVerifyDialog {...props} prompt={PROMPT} />;

export default LikeLimitModal;
