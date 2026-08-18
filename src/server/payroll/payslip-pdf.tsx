import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { formatCurrency } from "@/lib/money";
import { monthLabel, formatDisplayDate } from "@/lib/time";
import type { PayslipViewData } from "@/components/payroll/payslip-view";

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, color: "#111827", fontFamily: "Helvetica" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", borderBottomWidth: 1, borderBottomColor: "#e5e7eb", paddingBottom: 14 },
  companyName: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  companyAddress: { fontSize: 9, color: "#6b7280", marginTop: 2 },
  headerRight: { textAlign: "right" },
  metaGrid: { flexDirection: "row", flexWrap: "wrap", borderBottomWidth: 1, borderBottomColor: "#e5e7eb", paddingVertical: 14 },
  metaItem: { width: "25%", marginBottom: 8 },
  metaLabel: { fontSize: 8, color: "#6b7280" },
  metaValue: { fontSize: 10, fontFamily: "Helvetica-Bold", marginTop: 2 },
  columns: { flexDirection: "row", gap: 24, paddingVertical: 14 },
  column: { flex: 1 },
  sectionTitle: { fontSize: 9, fontFamily: "Helvetica-Bold", color: "#6b7280", textTransform: "uppercase", marginBottom: 8 },
  line: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5 },
  lineFormula: { fontSize: 7, color: "#9ca3af", marginBottom: 5 },
  totalLine: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#e5e7eb", paddingTop: 8, marginTop: 8, fontFamily: "Helvetica-Bold" },
  netBox: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f3f4f6", padding: 14, borderRadius: 4, marginTop: 8 },
  netLabel: { fontSize: 11, fontFamily: "Helvetica-Bold" },
  netValue: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  footer: { fontSize: 7, color: "#9ca3af", marginTop: 18, lineHeight: 1.5 },
});

function PayslipDocument({ data }: { data: PayslipViewData }) {
  const earnings = data.breakdown.filter((l) => l.type === "EARNING");
  const deductions = data.breakdown.filter((l) => l.type === "DEDUCTION");

  return (
    <Document title={`Payslip ${monthLabel(data.periodMonth, data.periodYear)} — ${data.employeeName}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.companyName}>{data.companyName}</Text>
            {data.companyAddress ? <Text style={styles.companyAddress}>{data.companyAddress}</Text> : null}
          </View>
          <View style={styles.headerRight}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>Payslip</Text>
            <Text style={{ color: "#6b7280", marginTop: 2 }}>{monthLabel(data.periodMonth, data.periodYear)}</Text>
          </View>
        </View>

        <View style={styles.metaGrid}>
          <Meta label="Employee" value={data.employeeName} />
          <Meta label="Employee ID" value={data.employeeCode} />
          <Meta label="Department" value={data.department ?? "-"} />
          <Meta label="Designation" value={data.designation ?? "-"} />
          <Meta label="Paid days" value={`${data.paidDays} of ${data.workingDays}`} />
          <Meta label="Loss of pay" value={data.lopDays ? `${data.lopDays} day(s)` : "None"} />
          <Meta label="Payment date" value={data.paymentDate ? formatDisplayDate(data.paymentDate) : "Pending"} />
        </View>

        <View style={styles.columns}>
          <View style={styles.column}>
            <Text style={styles.sectionTitle}>Earnings</Text>
            {earnings.map((line, i) => (
              <View key={`e-${i}`}>
                <View style={styles.line}>
                  <Text>{line.name}</Text>
                  <Text>{formatCurrency(line.amount, data.currency)}</Text>
                </View>
                <Text style={styles.lineFormula}>{line.formula}</Text>
              </View>
            ))}
            <View style={styles.totalLine}>
              <Text>Gross earnings</Text>
              <Text>{formatCurrency(data.grossEarnings, data.currency)}</Text>
            </View>
          </View>

          <View style={styles.column}>
            <Text style={styles.sectionTitle}>Deductions</Text>
            {deductions.length === 0 ? (
              <Text style={{ color: "#6b7280" }}>No deductions this period.</Text>
            ) : (
              deductions.map((line, i) => (
                <View key={`d-${i}`}>
                  <View style={styles.line}>
                    <Text>{line.name}</Text>
                    <Text>{formatCurrency(line.amount, data.currency)}</Text>
                  </View>
                  <Text style={styles.lineFormula}>{line.formula}</Text>
                </View>
              ))
            )}
            <View style={styles.totalLine}>
              <Text>Total deductions</Text>
              <Text>{formatCurrency(data.totalDeductions, data.currency)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.netBox}>
          <Text style={styles.netLabel}>Net salary</Text>
          <Text style={styles.netValue}>{formatCurrency(data.netSalary, data.currency)}</Text>
        </View>

        <Text style={styles.footer}>
          This is a computer-generated payslip and does not require a signature. Statutory components are applied from the
          configured rule set for this period and should be verified against current regulations.
        </Text>
      </Page>
    </Document>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaItem}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

export async function renderPayslipPdf(data: PayslipViewData): Promise<Buffer> {
  return renderToBuffer(<PayslipDocument data={data} />);
}
