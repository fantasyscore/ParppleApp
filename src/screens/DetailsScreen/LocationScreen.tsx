import React, { useEffect, useRef, useState } from "react";
import { ImageBackground, StatusBar, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../assets/Metrics";
import { applogo, bottomLayerShort, locationPin, welcomeBackground } from "../../helper/ImageAssets";
import { AppText, OUTFIT_REGULAR, PACIFICO_REGULAR, PLAYFAIR_BOLD, SIXTEEN, THIRTEEN, TWENTY_FOUR, WHITE } from "../../common/AppText";
import FastImage from "react-native-fast-image";
import FrameButton from "../../components/Onboarding/FrameButton";
import { useDispatch, useSelector } from "react-redux";
import { addProfile, loadSessionData } from "../../actions/authActions";
import { checkLocationPermission, EMPTY_LOCATION, fetchIpLocationPayload, fetchLocationPayload, LocationPayload, requestLocationPermission } from "../../services/locationService";

const LocationScreen = () => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const addProfileData = useSelector((state: any) => state?.auth?.addProfileData);
  const [submitting, setSubmitting] = useState(false);
  // Warm-start cache: if permission is already granted, fetch in the
  // background while the user reads the screen so Continue is instant.
  const prefetchedLocation = useRef<Promise<LocationPayload> | null>(null);

  useEffect(() => {
    console.log("[Location] Screen mounted, checking existing permission");
    (async () => {
      try {
        const granted = await checkLocationPermission();
        console.log("[Location] Existing permission granted:", granted);
        if (granted) {
          const promise = fetchLocationPayload();
          promise.catch((e) => {
            console.warn("[Location] Prefetch failed:", e);
            prefetchedLocation.current = null;
          });
          prefetchedLocation.current = promise;
        }
      } catch (error) {
        console.warn("[Location] Permission check error:", error);
      }
    })();
  }, []);

  const submitProfile = async (location: LocationPayload) => {
    const data = {
      ...addProfileData,
      ...location,
      fieldVisibility: { ...addProfileData?.fieldVisibility },
    };
    console.log("[Location] Final payload before addProfile():", data);
    const res: any = await (dispatch as any)(addProfile(data));
    // console.log(res,"resresresresres");
    
    // console.log("[Location] addProfile() responded, statusCode:", res?.statusCode);
    if (res?.statusCode == 200) {
      dispatch(loadSessionData());
    }
  };

  const onContinue = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      let location = EMPTY_LOCATION;
      console.log("[Location] Requesting location permission");
      const granted = await requestLocationPermission();
      console.log("[Location] Permission granted:", granted);
      if (granted) {
        try {
          location = await (prefetchedLocation.current ?? fetchLocationPayload());
        } catch (error) {
          console.warn("[Location] Exact location error:", error);
          location = await fetchIpLocationPayload();
        }
      } else {
        location = await fetchIpLocationPayload();
      }
      await submitProfile(location);
    } catch (error) {
      console.warn("[Location] Submit error:", error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <View style={[styles.content, { paddingTop: insets.top + metrics.hp4 }]}>
        <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
        <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
          Where Secrets Spark Love
        </AppText>
        <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
          Where do you live?
        </AppText>
        <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
          Set your location so that other people around you could match with your profile.
        </AppText>

        <View style={styles.pinArea}>
          <FastImage source={locationPin} resizeMode="contain" style={styles.pin} />
        </View>

        <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.note}>
          {submitting
            ? "Finding your location… this can take a few seconds."
            : "Want to find more people around you? Allow access to your location."}
        </AppText>
      </View>

      <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp2 }]}>
        <FrameButton label="Continue" onPress={onContinue} loading={submitting} active />
      </ImageBackground>
    </ImageBackground>
  );
};

export default LocationScreen;

const ACCENT = "#E6B7A8";
const CREAM = "#F2EDE7";

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#212123",
  },
  content: {
    flex: 1,
  },
  logo: {
    height: metrics.hp7,
    width: metrics.hp23,
    alignSelf: "center",
  },
  tagline: {
    color: ACCENT,
    textAlign: "center",
    marginTop: metrics.hp0_5,
  },
  title: {
    color: CREAM,
    textAlign: "center",
    marginTop: metrics.hp2,
  },
  subtitle: {
    color: "#BDBABC",
    textAlign: "center",
    marginTop: metrics.hp0_5,
    lineHeight: 20,
    paddingHorizontal: metrics.hp3,
  },
  // The pin illustration takes the space between the texts
  pinArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: metrics.hp2,
  },
  pin: {
    width: "80%",
    height: "100%",
  },
  panel: {
    paddingTop: metrics.hp5,
  },
  note: {
    color: "#BDBABC",
    textAlign: "center",
    marginHorizontal: metrics.hp3,
    marginBottom: metrics.hp1,
    lineHeight: 20,
  },
});
