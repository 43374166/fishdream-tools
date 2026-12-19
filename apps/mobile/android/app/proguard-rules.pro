# The ML Kit Flutter bridge references every optional script at compile time.
# This app only uses Chinese and Latin recognition, so keep the unused script
# classes from causing release R8 failures.
-dontwarn com.google.mlkit.vision.text.devanagari.**
-dontwarn com.google.mlkit.vision.text.japanese.**
-dontwarn com.google.mlkit.vision.text.korean.**
