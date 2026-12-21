import type { ReactNode } from "react";
import "./key-guide.css";

/** 폰 화면처럼 그린 그림 한 장 (OpenAI 화면은 폰에서 버튼 자리가 PC와 다르다) */
function Phone({ title, right, children, label }: { title: string; right?: ReactNode; children: ReactNode; label: string }) {
  return (
    <div className="kg-phone" role="img" aria-label={label}>
      <div className="kg-top"><b>{title}</b>{right}</div>
      <div className="kg-body">{children}</div>
    </div>
  );
}

function Step({ n, title, href, go, children }: { n: number; title: string; href?: string; go?: string; children: ReactNode }) {
  return (
    <li className="kg-step">
      <h3><span className="kg-num">{n}</span>{title}</h3>
      {children}
      {href && <a className="btn btn-secondary btn-block" href={href} target="_blank" rel="noreferrer">{go} ↗</a>}
    </li>
  );
}

/** OpenAI API 키 받는 법 — 폰에서 그대로 따라 하기 */
export default function KeyGuide({ open }: { open: boolean }) {
  return (
    <details className="kg" open={open}>
      <summary>📱 폰으로 API 키 받는 법 (그림 보고 따라 하기)</summary>
      <ol className="kg-list">
        <Step n={1} title="OpenAI 가입·로그인" href="https://platform.openai.com/" go="OpenAI 열기">
          <p>챗GPT를 쓰고 있다면 <b>같은 계정</b>으로 로그인하면 돼요. 챗GPT 유료 구독과 API 요금은 <b>따로</b>예요.</p>
        </Step>

        <Step n={2} title="카드 등록하고 5달러 충전" href="https://platform.openai.com/settings/organization/billing/overview" go="충전 화면 열기">
          <Phone title="Billing" label="Billing 화면에서 Add payment details 또는 Buy credits 버튼을 누르는 그림">
            <span className="kg-dim">API credit balance</span>
            <span className="kg-big">US$0.00</span>
            <span className="kg-btn kg-hit">Add payment details</span>
            <span className="kg-dim">카드를 이미 등록했다면 Buy credits</span>
          </Phone>
          <ul>
            <li>금액은 최소인 <b>5달러</b>면 시작하기 충분해요.</li>
            <li><b>auto-reload(자동 충전)</b>가 처음부터 켜져 있어요. 원하지 않으면 <b>꼭 끄고</b> 결제하세요.</li>
            <li>선불카드는 안 되고, 해외 결제가 되는 신용·체크카드여야 해요.</li>
            <li>충전한 돈은 1년 뒤 사라지고 환불이 안 돼요.</li>
          </ul>
        </Step>

        <Step n={3} title="오른쪽 위 ⋯ 를 눌러 키 만들기" href="https://platform.openai.com/api-keys" go="API 키 화면 열기">
          <Phone title="API keys" right={<span className="kg-dots kg-hit">⋯</span>} label="API keys 화면 오른쪽 위 점 세 개를 누르고 새 시크릿 키 생성을 고르는 그림">
            <span className="kg-menu"><span>↗ API 키 사용량</span><span className="kg-hit">+ 새 시크릿 키 생성</span></span>
          </Phone>
          <p>폰에서는 만들기 버튼이 <b>⋯</b> 안에 숨어 있어요. 영어 화면이면 <b>Create new secret key</b>예요.</p>
          <Phone title="Create new secret key" label="아무것도 바꾸지 않고 맨 아래 Create secret key 버튼을 누르는 그림">
            <span className="kg-dim">Name (Optional)</span>
            <span className="kg-field">비워 둬도 돼요</span>
            <span className="kg-dim">Permissions</span>
            <span className="kg-seg"><b>All</b><span>Restricted</span><span>Read only</span></span>
            <span className="kg-btn kg-hit kg-right">Create secret key</span>
          </Phone>
          <p>다른 건 그대로 두고 맨 아래 <b>Create secret key</b>만 누르세요.</p>
        </Step>

        <Step n={4} title="키를 복사해서 위 칸에 붙여 넣기">
          <Phone title="Save your key" label="sk-로 시작하는 키를 복사하는 그림">
            <span className="kg-copy"><span className="kg-field">sk-proj-••••••••</span><span className="kg-btn kg-hit">Copy</span></span>
          </Phone>
          <p>키는 <b>이때 한 번만</b> 보여요. 바로 복사하고 이 화면으로 돌아와 위의 <b>API 키 붙여 넣기</b> 칸에 넣은 뒤 <b>연결 확인하고 저장</b>을 누르세요. 놓쳤다면 3번을 다시 하면 돼요.</p>
          <p className="kg-warn">키는 비밀번호와 같아요. 카톡방이나 댓글에 올리지 마세요.</p>
          <a className="btn btn-primary btn-block" href="#api-key">위 칸으로 가기 ↑</a>
        </Step>

        <Step n={5} title="사진 만들 때 '본인 인증'이 필요하다고 나오면" href="https://platform.openai.com/settings/organization/general" go="인증 화면 열기">
          <p>계정에 따라 OpenAI가 사진 기능에 본인 인증을 요구할 수 있어요. <b>Verify Organization</b>을 누르고 <b>실물 신분증</b>을 촬영하세요. 캡처나 모바일 신분증은 안 돼요. 안 나오면 건너뛰세요.</p>
        </Step>
      </ol>
      <p className="muted small" style={{ margin: 0 }}>요금은 대략 게시물 1개(4장, 사진 포함)에 수십~백 원대예요. 사진 없이 글만이면 훨씬 적어요. OpenAI 화면은 조금씩 바뀔 수 있어요.</p>
    </details>
  );
}
