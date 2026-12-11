// Bundled, human-readable translations. No translation service is contacted.
export const CATEGORIES = ['pharmacy', 'clinic', 'office', 'general'];
export const PHRASES = [
  { id: 'p-dose', category: 'pharmacy', en: 'How many times a day do I take this?', ja: 'この薬は1日に何回飲みますか？' },
  { id: 'p-food', category: 'pharmacy', en: 'Do I take this before or after food?', ja: '食前と食後、どちらに飲みますか？' },
  { id: 'p-allergy', category: 'pharmacy', en: 'I have a food allergy to: ____', ja: '食物アレルギーがあります：____' },
  { id: 'p-write', category: 'pharmacy', en: 'Please write down how to take this medicine.', ja: '薬の飲み方を書いてください。' },
  { id: 'c-speak', category: 'clinic', en: 'Speaking is difficult for me. I will type here.', ja: '声で話すことが難しいため、ここに入力します。' },
  { id: 'c-explain', category: 'clinic', en: 'Please explain what will happen next.', ja: '次に何をするのか教えてください。' },
  { id: 'c-pain', category: 'clinic', en: 'I have pain here: ____', ja: 'ここに痛みがあります：____' },
  { id: 'o-docs', category: 'office', en: 'Which documents do I need?', ja: 'どの書類が必要ですか？' },
  { id: 'o-help', category: 'office', en: 'Please help me fill in this form.', ja: 'この書類の記入を手伝ってください。' },
  { id: 'o-pay', category: 'office', en: 'Please show me the amount to pay.', ja: '支払う金額を見せてください。' },
  { id: 'g-deaf', category: 'general', en: 'I am deaf / hard of hearing. Please write or type here.', ja: '耳が聞こえない・聞こえにくいです。ここに書くか入力してください。' },
  { id: 'g-face', category: 'general', en: 'Please face me and speak slowly.', ja: 'こちらを向いて、ゆっくり話してください。' },
  { id: 'g-repeat', category: 'general', en: 'Could you repeat that?', ja: 'もう一度お願いします。' },
  { id: 'g-yes', category: 'general', en: 'Yes', ja: 'はい' },
  { id: 'g-no', category: 'general', en: 'No', ja: 'いいえ' },
  { id: 'g-thanks', category: 'general', en: 'Thank you', ja: 'ありがとうございます' },
];

// Fictional demonstration, deliberately contains no dosage or medical advice.
export const SAMPLE = [
  { who: 'me', en: 'Hello. I am hard of hearing. Please type here.', ja: 'こんにちは。耳が聞こえにくいので、ここに入力してください。' },
  { who: 'them', en: 'Of course. How can I help you today?', ja: 'もちろんです。今日はどうされましたか？' },
  { who: 'me', en: 'I would like to ask about my medicine.', ja: '薬について質問したいです。' },
  { who: 'them', en: 'Please show me the medicine label.', ja: '薬のラベルを見せてください。' },
  { who: 'me', en: 'Could you write down the instructions?', ja: '飲み方を書いていただけますか？' },
  { who: 'them', en: 'Yes. Let’s check the label together.', ja: 'はい。一緒にラベルを確認しましょう。' },
];
