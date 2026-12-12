export default {
  expo: {
    name: "PlantFriends",
    slug: "plantfriends",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: "plantfriends",
    userInterfaceStyle: "automatic",
    ios: {
      supportsTablet: false,
      bundleIdentifier: "com.thekian.plantfriends",
      googleServicesFile: process.env.GOOGLE_SERVICES_PLIST ?? "./GoogleService-Info.plist",
      usesAppleSignIn: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false
      },
      entitlements: {
        // App Check's App Attest provider (src/services/AppCheck.ts) needs
        // this, or release builds can't get App Check tokens.
        "com.apple.developer.devicecheck.appattest-environment": "production"
      },
      // Required-reason APIs that React Native and Expo themselves use.
      // Library manifests are merged in at build time as well.
      privacyManifests: {
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
            NSPrivacyAccessedAPITypeReasons: ["CA92.1"]
          },
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp",
            NSPrivacyAccessedAPITypeReasons: ["C617.1"]
          },
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategorySystemBootTime",
            NSPrivacyAccessedAPITypeReasons: ["35F9.1"]
          },
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryDiskSpace",
            NSPrivacyAccessedAPITypeReasons: ["E174.1"]
          }
        ]
      }
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/images/adaptive-icon.png",
        backgroundColor: "#3D6B47"
      },
      package: "com.thekian.plantfriends",
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
      blockedPermissions: [
        "android.permission.RECORD_AUDIO",
        "android.permission.SYSTEM_ALERT_WINDOW"
      ]
    },
    extra: {
      eas: {
        projectId: "449973a1-5199-4404-834e-afb4fa814e75"
      }
    },
    plugins: [
      "@react-native-firebase/app",
      // Must come before app-check: fixes its Swift AppDelegate edit.
      "./plugins/withAppCheckSwiftFix",
      "@react-native-firebase/app-check",
      "@react-native-firebase/auth",
      "@react-native-firebase/crashlytics",
      "@react-native-google-signin/google-signin",
      "expo-apple-authentication",
      "@react-native-community/datetimepicker",
      "expo-font",
      "expo-notifications",
      [
        // React Native Firebase needs static frameworks on iOS.
        "expo-build-properties",
        {
          ios: {
            useFrameworks: "static",
            forceStaticLinking: ["RNFBApp", "RNFBAppCheck", "RNFBAuth", "RNFBCrashlytics", "RNFBFirestore", "RNFBFunctions"]
          }
        }
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/images/splash.png",
          imageWidth: 200,
          resizeMode: "contain",
          backgroundColor: "#F6F4EE"
        }
      ]
    ]
  }
};
