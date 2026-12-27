// 글자를 읽는 동안 화면이 꺼지지 않게 한다. 폰이 잠들면 읽기도 멈춘다.
/** 돌려받은 함수를 부르면 원래대로 */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | undefined, over = false;
  const ask = async () => {
    if (over || document.visibilityState !== 'visible') return;
    try {
      lock = await navigator.wakeLock.request('screen');
      if (over) void lock.release();
    } catch { /* 배터리 절약 중이거나 지원하지 않는 브라우저. 읽기는 그대로 된다 */ }
  };
  document.addEventListener('visibilitychange', ask); // 다른 앱에 다녀오면 풀려 있다
  void ask();
  return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
}
