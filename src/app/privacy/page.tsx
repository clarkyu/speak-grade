export const metadata = { title: "隐私说明" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 p-6">
      <h1 className="text-2xl font-bold">隐私说明</h1>
      <div className="mt-4 space-y-4 text-sm leading-6 text-stone-700">
        <p>
          <strong>谁能听到学生的录音？</strong>
          仅学生所在班级的任课教师可以收听和查看提交的录音、视频与转写文本。其他学生、其他班级的教师均无法访问。
        </p>
        <p>
          <strong>AI 如何处理录音？</strong>
          录音会通过语音识别服务转写为文字，再由大语言模型依据教师设定的评分量规生成评分建议。AI
          的评分仅作为教师批改的参考，最终成绩由教师确认后才会发布给学生。
        </p>
        <p>
          <strong>数据保留</strong>
          ：学生退出班级或注销账号时，可联系教师删除对应的提交记录；删除提交时关联的音视频文件将一并清理。
        </p>
        <p>
          <strong>我们不会</strong>将学生录音用于广告、模型训练或任何与作业评阅无关的用途。
        </p>
      </div>
    </main>
  );
}
