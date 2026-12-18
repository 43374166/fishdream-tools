import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/api/api_client.dart';

class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  List<Map<String, dynamic>> _tasks = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final rows = await ApiClient.instance.tasks(taskType: 'contract_review');
      setState(() {
        _tasks = rows
            .map((item) => (item as Map).cast<String, dynamic>())
            .toList();
      });
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 12, 12, 8),
          child: Row(
            children: [
              const Expanded(
                child: Text(
                  '当前账号的合同审计记录',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
              IconButton(onPressed: _load, icon: const Icon(Icons.refresh)),
            ],
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _tasks.isEmpty
                  ? const Center(child: Text('暂无合同审计记录'))
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                        itemCount: _tasks.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (context, index) {
                          final task = _tasks[index];
                          return Card(
                            child: ListTile(
                              contentPadding: const EdgeInsets.all(14),
                              leading: const CircleAvatar(
                                child: Icon(Icons.description),
                              ),
                              title: Text(
                                task['title']?.toString() ?? '合同审计',
                              ),
                              subtitle: Padding(
                                padding: const EdgeInsets.only(top: 5),
                                child: Text(
                                  '${_status(task['status'])} · ${_date(task['createdAt'])} · ${((task['promptTokens'] as num? ?? 0) + (task['completionTokens'] as num? ?? 0)).toInt()} token',
                                ),
                              ),
                              trailing: task['overallRisk'] == null
                                  ? null
                                  : _RiskChip(
                                      level: task['overallRisk'].toString(),
                                    ),
                            ),
                          );
                        },
                      ),
                    ),
        ),
      ],
    );
  }
}

class _RiskChip extends StatelessWidget {
  const _RiskChip({required this.level});

  final String level;

  @override
  Widget build(BuildContext context) {
    final (label, color) = switch (level) {
      'high' => ('高风险', Colors.red),
      'low' => ('低风险', Colors.green),
      _ => ('中风险', Colors.orange),
    };
    return Chip(
      label: Text(label),
      side: BorderSide(color: color.withValues(alpha: 0.4)),
      backgroundColor: color.withValues(alpha: 0.1),
      visualDensity: VisualDensity.compact,
    );
  }
}

String _status(dynamic status) => switch (status?.toString()) {
      'success' => '已完成',
      'failed' => '失败',
      _ => '处理中',
    };

String _date(dynamic value) {
  final parsed = DateTime.tryParse(value?.toString() ?? '');
  return parsed == null ? '' : DateFormat('MM-dd HH:mm').format(parsed.toLocal());
}
