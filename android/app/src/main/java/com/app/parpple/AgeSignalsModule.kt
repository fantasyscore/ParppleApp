package com.app.parpple

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.google.android.play.agesignals.AgeSignalsAccessRequest
import com.google.android.play.agesignals.AgeSignalsException
import com.google.android.play.agesignals.AgeSignalsManager
import com.google.android.play.agesignals.AgeSignalsManagerFactory
import com.google.android.play.agesignals.AgeSignalsRequest
import com.google.android.play.agesignals.model.AgeRangeSource
import com.google.android.play.agesignals.model.AgeSignalsStatus

/**
 * Play Age Signals API (beta), following https://developer.android.com/google/play/age-signals/request-age-signals :
 * 1. requestAgeSignalsAccess(Activity) -> SHARED / NOT_SHARED / VERIFICATION_REQUIRED (Play may show its own prompt)
 * 2. when SHARED: checkAgeSignals() -> ageLower / ageUpper / ageRangeSource
 *
 * Resolves (never rejects) a map: { status, ageLower?, ageUpper?, ageRangeSource?, errorCode? }. The JS side decides
 * what to do. Per the API terms the result is only used for age-appropriate access, never for ads or analytics.
 */
class AgeSignalsModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private val manager: AgeSignalsManager by lazy { AgeSignalsManagerFactory.create(reactContext.applicationContext) }

    override fun getName(): String = "AgeSignals"

    @ReactMethod
    fun check(promise: Promise) {
        val activity = currentActivity
        if (activity == null) {
            promise.resolve(Arguments.createMap().apply { putString("status", "NO_ACTIVITY") })
            return
        }
        // Passing the current Activity allows the Play Store to render the age sharing prompt UI if required
        val accessRequest = AgeSignalsAccessRequest.builder().setActivity(activity).build()
        manager.requestAgeSignalsAccess(accessRequest)
            .addOnSuccessListener { accessResult ->
                when (accessResult.ageSignalsStatus()) {
                    AgeSignalsStatus.SHARED -> retrieveAgeSignals(promise)
                    AgeSignalsStatus.VERIFICATION_REQUIRED ->
                        promise.resolve(Arguments.createMap().apply { putString("status", "VERIFICATION_REQUIRED") })
                    else -> promise.resolve(Arguments.createMap().apply { putString("status", "NOT_SHARED") })
                }
            }
            .addOnFailureListener { exception -> promise.resolve(errorResult(exception)) }
    }

    private fun retrieveAgeSignals(promise: Promise) {
        manager.checkAgeSignals(AgeSignalsRequest.builder().build())
            .addOnSuccessListener { result ->
                val map = Arguments.createMap().apply {
                    putString("status", "SHARED")
                    val lower = result.ageLower()
                    val upper = result.ageUpper()
                    if (lower != null) putInt("ageLower", lower) else putNull("ageLower")
                    if (upper != null) putInt("ageUpper", upper) else putNull("ageUpper")
                    putString("ageRangeSource", sourceName(result.ageRangeSource()))
                }
                promise.resolve(map)
            }
            .addOnFailureListener { exception -> promise.resolve(errorResult(exception)) }
    }

    private fun sourceName(source: Int?): String? = when (source) {
        AgeRangeSource.TIER_A -> "TIER_A"
        AgeRangeSource.TIER_B -> "TIER_B"
        AgeRangeSource.TIER_C -> "TIER_C"
        AgeRangeSource.TIER_D -> "TIER_D"
        else -> null
    }

    private fun errorResult(exception: Exception): WritableMap = Arguments.createMap().apply {
        putString("status", "ERROR")
        // AgeSignalsErrorCode (https://developer.android.com/google/play/age-signals/handle-errors)
        putInt("errorCode", (exception as? AgeSignalsException)?.errorCode ?: -100)
    }
}
