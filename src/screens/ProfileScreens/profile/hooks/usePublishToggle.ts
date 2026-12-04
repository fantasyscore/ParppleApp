import { useDispatch, useSelector } from "react-redux";
import { publishProfileEveryone } from "../../../../actions/authActions";
import { toastAlert } from "../../../../actions/UploadImageActions";
import NavigationService from "../../../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../../../navigation/routes";
import { hasPublishPlan } from "../../../../utils/profile";


/** Publish / hide the profile. Men need a publish plan; everyone else toggles freely. */
export function usePublishToggle(userData: any) {
  const dispatch = useDispatch();
  const profileHide = useSelector((state: any) => state.auth.profileHide);

  const canManagePublish = userData?.gender === "female" || (userData?.gender === "male" && hasPublishPlan(userData));
  // True when the profile is currently hidden, i.e. the button offers to publish it
  const isHidden = userData?.isPublish === false || profileHide === "Hide";

  const onPress = () => {
    if (!canManagePublish) {
      NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);
      return;
    }
    dispatch(publishProfileEveryone({ isPublish: userData?.isPublish == false }));
    toastAlert.showToastError(userData?.isPublish === false ? "Your profile is published" : "Your profile is hidden");
  };

  // The button opens the plans instead of toggling (men without a publish plan)
  const needsSubscription = !canManagePublish;

  return { isHidden, needsSubscription, onPress };
}
