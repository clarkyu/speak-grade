"use client";

import { useActionState } from "react";
import { generateAssignmentAction } from "@/server/actions/assignments";
import { Button, Card, Input, Label, Select } from "@/components/ui";

export default function NewAssignmentPage() {
  const [state, action, pending] = useActionState(generateAssignmentAction, undefined);

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-bold">AI 出题</h1>
        <p className="mt-1 text-sm text-stone-500">
          填写主题与要求，AI 会生成题目、说明和评分量规，生成后可逐题修改或重新生成。
        </p>
      </div>
      <Card>
        {state?.error && (
          <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-600">{state.error}</p>
        )}
        <form action={action} className="space-y-4">
          <div>
            <Label htmlFor="topic">主题</Label>
            <Input
              id="topic"
              name="topic"
              required
              placeholder="如：My favorite season / 介绍一位家人"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="language">目标语言</Label>
              <Select id="language" name="language" defaultValue="en-US">
                <option value="en-US">英语 (en-US)</option>
                <option value="en-GB">英语 (en-GB)</option>
                <option value="ja-JP">日语 (ja-JP)</option>
                <option value="fr-FR">法语 (fr-FR)</option>
                <option value="de-DE">德语 (de-DE)</option>
                <option value="es-ES">西班牙语 (es-ES)</option>
                <option value="zh-CN">中文 (zh-CN)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="feedbackLanguage">评语语言</Label>
              <Select id="feedbackLanguage" name="feedbackLanguage" defaultValue="zh-CN">
                <option value="zh-CN">中文</option>
                <option value="en-US">英语</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="gradeLevel">年级</Label>
              <Input id="gradeLevel" name="gradeLevel" required placeholder="如：初二 / Grade 8" />
            </div>
            <div>
              <Label htmlFor="difficulty">难度</Label>
              <Select id="difficulty" name="difficulty" defaultValue="intermediate">
                <option value="beginner">入门</option>
                <option value="intermediate">中等</option>
                <option value="advanced">进阶</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="type">题型</Label>
              <Select id="type" name="type" defaultValue="OPEN_RESPONSE">
                <option value="OPEN_RESPONSE">自由表达</option>
                <option value="READ_ALOUD">朗读</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="questionCount">题目数量</Label>
              <Select id="questionCount" name="questionCount" defaultValue="3">
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} 题
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "AI 生成中，约需十几秒…" : "生成作业"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
