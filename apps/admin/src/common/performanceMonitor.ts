// 构建性能监控工具
import type { Plugin } from 'vite';

export interface BuildMetrics {
  timestamp: string;
  duration: number; // 构建总耗时(ms)
  fileCount: number; // 文件数量
  totalSize: number; // 总大小(字节)
  chunkSizes: {
    [chunkName: string]: number;
  };
  warnings: string[];
  errors: string[];
}

// 性能监控类
class PerformanceMonitor {
  private startTime: number = 0;
  private metrics: BuildMetrics = {
    timestamp: '',
    duration: 0,
    fileCount: 0,
    totalSize: 0,
    chunkSizes: {},
    warnings: [],
    errors: []
  };

  // 开始监控
  start() {
    this.startTime = Date.now();
    this.metrics.timestamp = new Date().toISOString();
    console.log('🚀 开始构建性能监控...');
  }

  // 记录构建结果
  recordBuildResult(bundle: any) {
    const endTime = Date.now();
    this.metrics.duration = endTime - this.startTime;

    if (bundle) {
      let totalSize = 0;
      let fileCount = 0;

      for (const [fileName, chunk] of Object.entries(bundle as any)) {
        if (chunk && typeof chunk === 'object' && 'code' in chunk) {
          // 类型安全检查：确保code是字符串
          const code = chunk.code;
          if (typeof code !== 'string') {
            console.warn(`⚠️ Chunk代码非字符串类型: ${fileName}`);
            continue;
          }

          const size = Buffer.byteLength(code, 'utf8');
          totalSize += size;
          fileCount++;

          // 记录各个chunk的大小
          const chunkName = fileName.replace(/\.[^-]+$/, '');
          this.metrics.chunkSizes[chunkName] = size;
        }
      }

      this.metrics.fileCount = fileCount;
      this.metrics.totalSize = totalSize;
    }

    this.printReport();
  }

  // 记录警告和错误
  recordWarning(warning: string) {
    this.metrics.warnings.push(warning);
  }

  recordError(error: string) {
    this.metrics.errors.push(error);
  }

  // 打印性能报告
  private printReport() {
    console.log('\n📊 === 构建性能报告 ===');
    console.log(`⏰ 构建时间: ${this.metrics.duration}ms`);
    console.log(`📁 文件数量: ${this.metrics.fileCount}`);
    console.log(`📦 总大小: ${this.formatSize(this.metrics.totalSize)}`);

    // 按大小排序显示chunk信息
    const sortedChunks = Object.entries(this.metrics.chunkSizes)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10); // 显示前10个最大的chunk

    console.log('\n📈 主要Chunk大小:');
    sortedChunks.forEach(([name, size]) => {
      console.log(`  ${name}: ${this.formatSize(size)}`);
    });

    if (this.metrics.warnings.length > 0) {
      console.log('\n⚠️ 警告:');
      this.metrics.warnings.forEach(warning => console.log(`  ${warning}`));
    }

    if (this.metrics.errors.length > 0) {
      console.log('\n❌ 错误:');
      this.metrics.errors.forEach(error => console.log(`  ${error}`));
    }

    // 性能建议
    this.printPerformanceSuggestions();
    console.log('================================\n');
  }

  // 格式化文件大小
  private formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';

    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // 性能优化建议
  private printPerformanceSuggestions() {
    const suggestions: string[] = [];

    // 检查vendor chunk大小
    const vendorSizes = Object.entries(this.metrics.chunkSizes)
      .filter(([name]) => name.includes('vendor'))
      .reduce((sum, [, size]) => sum + size, 0);

    if (vendorSizes > 2 * 1024 * 1024) { // 超过2MB
      suggestions.push('❌ Vendor包过大，建议使用按需加载或代码分割');
    }

    // 检查是否有过大的chunk
    const largeChunks = Object.entries(this.metrics.chunkSizes)
      .filter(([, size]) => size > 500 * 1024); // 超过500KB

    if (largeChunks.length > 0) {
      suggestions.push('⚠️ 存在过大的Chunk，建议进一步分割代码');
    }

    // 构建时间过长
    if (this.metrics.duration > 30000) { // 超过30秒
      suggestions.push('⏱️ 构建时间过长，检查是否有不必要的依赖或优化构建配置');
    }

    if (suggestions.length > 0) {
      console.log('\n💡 性能优化建议:');
      suggestions.forEach(suggestion => console.log(`  ${suggestion}`));
    }
  }

  // 获取性能指标
  getMetrics(): BuildMetrics {
    return { ...this.metrics };
  }
}

// 创建Vite插件
export function performanceMonitorPlugin(): Plugin {
  const monitor = new PerformanceMonitor();

  return {
    name: 'vite-plugin-performance-monitor',

    buildStart() {
      monitor.start();
    },

    transform(code, id) {
      // 记录大型文件
      if (code.length > 100 * 1024) { // 超过100KB
        console.warn(`📄 大型文件: ${id} (${formatSize(code.length)})`);
      }
      return code;
    },

    generateBundle(_, bundle) {
      monitor.recordBuildResult(bundle);
    },

    handleHotUpdate({ file }) {
      console.log(`🔥 热更新文件: ${file}`);
    }
  };
}

// 导出工具函数
export const formatSize = (bytes: number) => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export default PerformanceMonitor;
