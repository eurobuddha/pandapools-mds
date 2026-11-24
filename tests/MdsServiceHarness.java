// Exercise the built service with the same Java object, restricted Rhino scope and SQL dialect as MiniHub.
// The command bridge supplies fixed replies and never opens a node or wallet.
package org.minima.system.mds.runnable;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.*;
import org.minima.utils.json.JSONArray;
import org.minima.utils.json.JSONObject;
import org.mozilla.javascript.*;

public class MdsServiceHarness extends MDSJS {
    private final Context ctx;
    private final Scriptable scope;
    private final Connection db;
    private int notices;
    private final String pool = "0x" + "AB".repeat(32);
    MdsServiceHarness(Context ctx, Scriptable scope, Connection db) {
        super(null, "0x00", "offline", ctx, scope);
        this.ctx = ctx;
        this.scope = scope;
        this.db = db;
    }
    private void reply(Function cb, JSONObject answer) {
        if (cb == null) return;
        Object data = NativeJSON.parse(ctx, scope, answer.toString(), (cx, sc, self, args) -> args[1]);
        cb.call(ctx, scope, scope, new Object[]{data});
    }
    @Override public void log(String text) {}
    @Override public void cmd(String q) { cmd(q, null); }
    @Override public void cmd(String q, Function cb) {
        JSONObject result = new JSONObject(), item = new JSONObject();
        result.put("status", true);
        if (q.equals("checkmode")) { item.put("writemode", true); item.put("dblocked", false); }
        else if (q.startsWith("keys action:genkey ")) item.put("publickey", "0x3FFDB1A06A2DCA90BEE0D7C0F5BA62B9AF23BF5D73A23D63555492F88D1E3828");
        else if (q.equals("block")) item.put("block", "5000");
        else if (q.startsWith("txn") || q.startsWith("newscript")) throw new AssertionError("Unexpected write for HELD pool: " + q);
        if (item.size() > 0) result.put("response", item); else result.put("response", new JSONArray());
        reply(cb, result);
    }
    @Override public void sql(String q) { sql(q, null); }
    @Override public void sql(String q, Function cb) {
        JSONObject result = new JSONObject();
        JSONArray rows = new JSONArray();
        try (Statement stmt = db.createStatement()) {
            if (stmt.execute(q)) try (ResultSet rs = stmt.getResultSet()) {
                ResultSetMetaData meta = rs.getMetaData();
                while (rs.next()) {
                    JSONObject row = new JSONObject();
                    for (int i = 1; i <= meta.getColumnCount(); i++) row.put(meta.getColumnLabel(i), rs.getString(i));
                    rows.add(row);
                }
            }
            result.put("rows", rows);
            result.put("status", true);
        } catch (SQLException err) {
            result.put("status", false);
            result.put("error", err.toString());
        }
        reply(cb, result);
    }
    @Override public void notify(String text) {
        if (!text.contains(pool)) throw new AssertionError("Notification lacks full address");
        notices++;
    }
    public static void main(String[] args) throws Exception {
        Context ctx = Context.enter();
        try (Connection db = DriverManager.getConnection("jdbc:h2:mem:upkeep")) {
            ctx.setOptimizationLevel(-1);
            ctx.setLanguageVersion(Context.VERSION_ES6);
            ctx.setMaximumInterpreterStackDepth(1024);
            ctx.setClassShutter(name -> name.startsWith("org.minima.system.mds.runnable"));
            Scriptable scope = ctx.initStandardObjects();
            MdsServiceHarness host = new MdsServiceHarness(ctx, scope, db);
            ScriptableObject.putProperty(scope, "MDS", Context.javaToJS(host, scope));
            ctx.evaluateString(scope, Files.readString(Path.of(args[0])), "service.js", 1, null);
            if (!Boolean.TRUE.equals(ScriptableObject.getProperty(scope, "READY"))) throw new AssertionError("Service failed to initialize");
            try (PreparedStatement row = db.prepareStatement("INSERT INTO pp_ownpools (address,opk,oadr,tok,kmin,tdec,signing_unverified) VALUES (?,?,?,?, '50',8,1)")) {
                row.setString(1, host.pool.toLowerCase(java.util.Locale.ROOT));
                for (int i = 2; i <= 4; i++) row.setString(i, "0x" + Integer.toString(i).repeat(64));
                row.executeUpdate();
            }
            ctx.evaluateString(scope, "lastRefreshTs=0; scan(); lastRefreshTs=0; scan();", "two passes", 1, null);
            if (host.notices != 1) throw new AssertionError("Expected one HELD notice, got " + host.notices);
            System.out.println("Native MDS bridge initialized; H2 stored the HELD notice once");
        } finally { Context.exit(); }
    }
}
