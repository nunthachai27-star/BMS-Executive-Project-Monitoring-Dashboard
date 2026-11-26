export function BusinessPlaceholder({ title, className = "" }: { title: string; className?: string }) {
  return (
    <div className={`biz-box ${className}`}>
      <div className="biz-title">{title}</div>
      <div className="muted small">ยังไม่เชื่อมต่อแหล่งข้อมูล</div>
    </div>
  );
}

export function BusinessSection() {
  return (
    <section className="card">
      <h2 className="card-title">ผลการดำเนินงานเชิงธุรกิจ</h2>
      <div className="biz-grid">
        <BusinessPlaceholder title="รายได้ (Revenue)" className="biz-rev" />
        <BusinessPlaceholder title="การใช้งานระบบ" className="biz-usage" />
        <BusinessPlaceholder title="Home Visit (Atlas HomeCare)" className="biz-hv" />
        <BusinessPlaceholder title="แนวโน้มการเยี่ยมบ้าน" className="biz-trend" />
      </div>
    </section>
  );
}
