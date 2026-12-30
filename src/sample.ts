/** A made-up person: no real records belong in this repository. */
export const sampleData = {
  exam_results: [
    { date: "2021-05-10", systolic_bp_mmhg: 138, diastolic_bp_mmhg: 88, hba1c_pct: 6.9, fasting_glucose_mmol_l: 7.4, ldl_cholesterol_mmol_l: 3.6, triglycerides_mmol_l: 2.3 },
    { date: "2022-05-12", systolic_bp_mmhg: 136, diastolic_bp_mmhg: 86, hba1c_pct: 7.1, fasting_glucose_mmol_l: 7.6, ldl_cholesterol_mmol_l: 3.4, triglycerides_mmol_l: 2.1 },
    { date: "2023-05-15", systolic_bp_mmhg: 142, diastolic_bp_mmhg: 90, hba1c_pct: 7.8, fasting_glucose_mmol_l: 8.5, ldl_cholesterol_mmol_l: 3.7, triglycerides_mmol_l: 2.6 },
    { date: "2024-05-13", systolic_bp_mmhg: 132, diastolic_bp_mmhg: 84, hba1c_pct: 7.1, fasting_glucose_mmol_l: 7.2, ldl_cholesterol_mmol_l: 3.1, triglycerides_mmol_l: 1.9 },
    { date: "2025-05-14", systolic_bp_mmhg: 126, diastolic_bp_mmhg: 80, hba1c_pct: 6.4, fasting_glucose_mmol_l: 6.5, ldl_cholesterol_mmol_l: 2.5, triglycerides_mmol_l: 1.5 },
  ],
  ultrasound_results: [
    { date: "2023-05-15", thyroid_nodule: "1类", breast_nodule: "1类", fatty_liver: "中度" },
    { date: "2024-05-13", thyroid_nodule: "1类", breast_nodule: "1类", fatty_liver: "轻度" },
    { date: "2025-05-14", thyroid_nodule: "1类", breast_nodule: "1类", fatty_liver: "无" },
  ],
  daily_measurements: [
    { date: "2025-06-01", weight_kg: 78.2, waist_cm: 92 },
    { date: "2025-07-01", weight_kg: 76.9, waist_cm: 90 },
    { date: "2025-08-01", weight_kg: 75.4, waist_cm: 88 },
  ],
  walking_summary: [
    { weeks_recorded: 12, weeks_on_target: 9, planned_count: 60, completed_count: 51 },
  ],
  weekly_tasks: [
    { week_ending: "2025-08-03", task_progress: "步行打卡5/5次", completion_rate: "100%", points_log: 50 },
    { week_ending: "2025-08-10", task_progress: "步行打卡4/5次", completion_rate: "80%", points_log: 40 },
  ],
  management_goals: { goals: "体重降至 72 kg，每周步行 5 次。", baseline: "体重 80 kg、腰围 95 cm。", progress: "体重 75.4 kg、腰围 88 cm。" },
};

export const sampleDsl = String.raw`root = Col([summaryCard, div1, annualTitle, bpChart, bpTable, glucoseTable, lipidTable, div2, usTitle, usTable, div3, dailyTitle, weightChart, waistNote, waistTable, div4, taskTitle, walkNote, taskTable, goalCard])
summaryCard = Card([summaryText], "soft")
summaryText = Text("糖化血红蛋白从 " + $data.exam_results[2].date + " 的 " + $data.exam_results[2].hba1c_pct + "% 降至 " + $data.exam_results[4].date + " 的 " + $data.exam_results[4].hba1c_pct + "%。下方按体检和日常监测分别展示。")
div1 = Divider()
annualTitle = Text("年度体检关键指标", "lg")
bpChart = Chart("line", @Each($data.exam_results, "row", {"日期":row.date,"收缩压(mmHg)":row.systolic_bp_mmhg,"舒张压(mmHg)":row.diastolic_bp_mmhg}), "日期", ["收缩压(mmHg)","舒张压(mmHg)"])
bpTable = Table(["日期","收缩压(mmHg)","舒张压(mmHg)"], @Each($data.exam_results, "row", [row.date,row.systolic_bp_mmhg,row.diastolic_bp_mmhg]))
glucoseTable = Table(["日期","糖化血红蛋白(%)","空腹血糖(mmol/L)"], @Each($data.exam_results, "row", [row.date, row.hba1c_pct, row.fasting_glucose_mmol_l]))
lipidTable = Table(["日期","LDL-C(mmol/L)","甘油三酯(mmol/L)"], @Each($data.exam_results, "row", [row.date, row.ldl_cholesterol_mmol_l, row.triglycerides_mmol_l]))
div2 = Divider()
usTitle = Text("历次超声结果", "lg")
usTable = Table(["日期","甲状腺","乳腺","脂肪肝"], @Each($data.ultrasound_results, "row", [row.date, row.thyroid_nodule, row.breast_nodule, row.fatty_liver]))
div3 = Divider()
dailyTitle = Text("日常监测", "lg")
weightChart = Chart("line", @Each($data.daily_measurements, "row", {"日期":row.date,"体重(kg)":row.weight_kg}), "日期", ["体重(kg)"])
waistNote = Text("体重与腰围明细")
waistTable = Table(["日期","体重(kg)","腰围(cm)"], @Each($data.daily_measurements, "row", [row.date, row.weight_kg, row.waist_cm]))
div4 = Divider()
taskTitle = Text("活动打卡与任务进度", "lg")
walkNote = Text("记录" + $data.walking_summary[0].weeks_recorded + "周，达标" + $data.walking_summary[0].weeks_on_target + "周；计划" + $data.walking_summary[0].planned_count + "次，完成" + $data.walking_summary[0].completed_count + "次。")
taskTable = Table(["周结束日","打卡进度","完成率","积分"], @Each($data.weekly_tasks, "row", [row.week_ending, row.task_progress, row.completion_rate, row.points_log]))
goalCard = Card([goalTitle, goalText, baselineText, progressText])
goalTitle = Text("阶段目标与进度", "lg")
goalText = Text($data.management_goals.goals)
baselineText = Text("基线：" + $data.management_goals.baseline)
progressText = Text("进展：" + $data.management_goals.progress)`;
