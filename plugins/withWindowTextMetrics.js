// 修 Android 上投屏 / 电脑窗口里的文字截断。
//
// React Native 0.88 量文字用的是全局的 DisplayMetricsHolder:density 取自默认屏(手机主屏),
// scaledDensity 取自应用资源;排版却按当前窗口的 density。窗口和手机主屏密度不一样时,
// 量出来的文字框会按两者的比例缩小,按钮、标签和标题就被裁掉。
// 这里在 MainActivity 里把这两个值换成当前窗口的。升级 React Native 后如果上游已修,删掉本插件。
const { withMainActivity } = require('expo/config-plugins');

const IMPORTS = `import android.content.res.Configuration
import android.util.DisplayMetrics
import android.util.Log
import android.view.ViewTreeObserver

import com.facebook.react.uimanager.DisplayMetricsHolder
`;

const METHODS = `  // React Native 会在创建根视图、配置变化时重写这份全局度量,所以每个时机都要再对一次。
  private fun useWindowTextMetrics() {
    val window = resources.displayMetrics
    val current = try {
      DisplayMetricsHolder.getScreenDisplayMetrics()
    } catch (e: IllegalStateException) {
      return // 还没初始化,等根视图挂上再说
    }
    if (current.density == window.density && current.scaledDensity == window.scaledDensity) return
    Log.i("C109TextMetrics", "density \${current.density} -> \${window.density}, scaledDensity \${current.scaledDensity} -> \${window.scaledDensity}")
    DisplayMetricsHolder.setScreenDisplayMetrics(DisplayMetrics().apply {
      setTo(current)
      density = window.density
      densityDpi = window.densityDpi
      scaledDensity = window.scaledDensity
    })
    this.window.decorView.requestLayout()
  }

  private val textMetricsListener = ViewTreeObserver.OnGlobalLayoutListener { useWindowTextMetrics() }

  override fun onContentChanged() {
    super.onContentChanged()
    useWindowTextMetrics()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    useWindowTextMetrics()
  }

`;

function insert(source, anchor, text, { after = false } = {}) {
  if (!source.includes(anchor)) throw new Error(`withWindowTextMetrics: MainActivity 里找不到「${anchor}」`);
  return source.replace(anchor, () => (after ? anchor + text : text + anchor));
}

module.exports = (config) =>
  withMainActivity(config, (mod) => {
    let source = mod.modResults.contents;
    if (source.includes('useWindowTextMetrics')) return mod;
    source = insert(source, 'import android.os.Build\n', IMPORTS);
    source = insert(source, 'super.onCreate(null)\n', '    window.decorView.viewTreeObserver.addOnGlobalLayoutListener(textMetricsListener)\n    useWindowTextMetrics()\n', { after: true });
    source = insert(source, '  /**\n   * Returns the name of the main component', METHODS);
    mod.modResults.contents = source;
    return mod;
  });
